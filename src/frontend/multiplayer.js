import { initSupabase } from '../lib/supabaseClient.js';
import { getDisplayName } from '../api/playerProfile.js';

const url = new URL(location.href);
const projection = url.searchParams.has('projection');
const token = new URLSearchParams(url.hash.slice(1)).get('token');
const requestedMode = url.searchParams.get('create');
const code = url.searchParams.get('code')?.trim().toUpperCase();
const letters = ['A', 'B', 'C', 'D'];
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const title = document.querySelector('#title');
const feedback = document.querySelector('#feedback');
const connection = document.querySelector('#connection');
const content = document.querySelector('#content');
const clock = document.querySelector('#clock');

const errors = {
  MP_AUTH_REQUIRED: 'Votre session a expiré. Reconnectez-vous pour reprendre la partie.',
  MP_FORBIDDEN: 'Ce compte ou ce lien ne donne pas accès à la partie.',
  MP_NOT_FOUND: 'Code ou lien invalide, ou partie expirée.',
  MP_FULL: 'La partie est pleine.',
  MP_INVALID_INPUT: 'Vérifiez les informations saisies.',
  MP_NOT_ENOUGH_QUESTIONS: 'Cette catégorie ne contient pas assez de questions compatibles. Réduisez le nombre de questions.',
  MP_NOT_ENOUGH_PLAYERS: 'Attendez que suffisamment de joueurs rejoignent le salon.',
  MP_INVALID_PHASE: 'Cette action est indisponible à cette étape de la partie.',
  MP_STALE_ROUND: 'La manche a changé.',
  MP_DEADLINE: 'Le temps de réponse est écoulé.',
};

let client;
let gameId = url.searchParams.get(projection ? 'projection' : 'game');
let resumeKey;
let busy = false;
let reading = false;
let stopped = false;
let connected = false;
let snapshot;
let signature;
let expiresAt;
let timer;
let projectionLink;

function element(tag, text, parent = content) {
  const node = document.createElement(tag);
  node.textContent = text;
  parent.append(node);
  return node;
}

function button(label, action, parent = content) {
  const node = element('button', label, parent);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}

function page(params = {}) {
  const destination = new URL(url.pathname, url.origin);
  destination.search = new URLSearchParams(params);
  return destination;
}

async function rpc(name, args) {
  const { data, error } = await client.rpc(name, args).abortSignal(AbortSignal.timeout(8000));
  if (error) throw error;
  return data;
}

function showError(error) {
  feedback.textContent = errors[error.message] || 'Service indisponible. Réessayez.';
}

function openGame(id) {
  localStorage.setItem(resumeKey, id);
  location.assign(page({ game: id }));
}

function form(name) {
  const node = document.querySelector('#' + name + '-form').content.firstElementChild.cloneNode(true);
  content.append(node);
  return node;
}

function submit(node, action) {
  node.addEventListener('submit', async (event) => {
    event.preventDefault();
    const values = new FormData(node);
    const submitter = node.querySelector('button');
    submitter.disabled = true;
    feedback.textContent = '';
    try {
      await action(values);
    } catch (error) {
      showError(error);
      submitter.disabled = false;
    }
  });
}

function showSignIn() {
  element('p', 'Connectez-vous pour accéder à la partie.');
  for (const [provider, label] of [['google', 'Google'], ['facebook', 'Facebook']]) {
    button('Continuer avec ' + label, async () => {
      const buttons = [...content.querySelectorAll('button')];
      buttons.forEach((node) => { node.disabled = true; });
      const root = new URL('../index.html', url);
      sessionStorage.setItem('cbq.pendingDestination', url.pathname + url.search);
      sessionStorage.removeItem('cbq.pendingAction');
      feedback.textContent = 'Redirection vers ' + label + '…';
      try {
        const { error } = await client.auth.signInWithOAuth({ provider, options: { redirectTo: root.href } });
        if (error) throw error;
      } catch (error) {
        sessionStorage.removeItem('cbq.pendingDestination');
        showError(error);
        buttons.forEach((node) => { node.disabled = false; });
      }
    });
  }
}

async function showCreate() {
  title.textContent = 'Créer une partie';
  const node = form('create');
  const { mode, category, players } = node.elements;
  mode.value = requestedMode === 'room' ? 'room' : 'network';
  const setCapacity = () => {
    const room = mode.value === 'room';
    players.min = room ? '4' : '2';
    players.max = room ? '200' : '10';
    players.value = room ? '20' : '6';
  };
  mode.addEventListener('change', setCapacity);
  setCapacity();
  const submitter = node.querySelector('button');
  submitter.disabled = true;
  const { data, error } = await client.from('categories').select('id,name').order('name');
  if (error) throw error;
  data.forEach(({ id, name }) => category.add(new Option(name, id)));
  submitter.disabled = data.length === 0;
  if (data.length === 0) element('p', 'Aucune catégorie disponible.');
  submit(node, async (values) => {
    const game = await rpc('mp_create', {
      p_mode: values.get('mode'), p_category_id: values.get('category'),
      p_question_count: Number(values.get('questions')), p_seconds: Number(values.get('seconds')),
      p_max_players: Number(values.get('players')),
    });
    openGame(game.game_id);
  });
}

function showJoin(user) {
  title.textContent = 'Rejoindre une partie';
  if (!code) {
    submit(form('code'), (values) => location.assign(page({ code: values.get('code').toUpperCase() })));
    return;
  }
  element('p', 'Code de la partie ' + code);
  const node = form('join');
  node.elements.namedItem('name').value = getDisplayName(user).slice(0, 40);
  submit(node, async (values) => {
    const game = await rpc('mp_join', { p_code: code, p_name: values.get('name').trim(), p_avatar: values.get('avatar') });
    openGame(game.game_id);
  });
}

function showLobby(state, host) {
  title.textContent = projection ? 'Projection · Salon' : 'Salon de la partie';
  if (host) {
    const link = page({ code: state.code });
    const codeText = element('p', state.code);
    codeText.className = 'mp-code';
    button('Copier le code', async () => {
      try {
        await navigator.clipboard.writeText(state.code);
        feedback.textContent = 'Code copié.';
      } catch {
        feedback.textContent = 'Sélectionnez le code affiché pour le copier.';
      }
    });
    const join = element('a', 'Lien pour rejoindre');
    join.href = link;
    const canvas = element('canvas', 'QR du lien de participation');
    import('https://cdn.jsdelivr.net/npm/qrcode@1.5.4/+esm')
      .then(({ default: qr }) => qr.toCanvas(canvas, link.href, { width: 200 }))
      .catch(() => canvas.replaceWith(document.createTextNode('QR indisponible. Le lien de participation est affiché.')));
    button('Démarrer', () => mutate('mp_start'));
  } else {
    element('p', 'En attente de l’animateur.');
  }
  if (state.players) {
    element('h2', 'Participants (' + state.players.length + ')');
    const list = element('ul', '');
    state.players.forEach((player) => element('li', playerName(player), list));
  }
}

function playerName(player) {
  return [player.avatar, player.name].filter(Boolean).join(' ');
}

function showQuestion(state, player) {
  if (state.question) {
    element('h2', state.question.text);
    if (state.question.image) {
      try {
        const source = new URL(state.question.image, new URL('../', url));
        if (['http:', 'https:'].includes(source.protocol)) {
          const image = element('img', '');
          image.alt = 'Illustration de la question';
          image.src = source.href;
        }
      } catch {
        // A missing illustration leaves the question playable.
      }
    }
  }
  const choices = element('div', '');
  choices.className = 'mp-choices';
  for (const letter of player ? state.choice_ids : letters) {
    const label = state.question?.choices[letter];
    const text = label ? letter + ' · ' + label : letter;
    if (player && state.phase === 'question') {
      const answer = button(text, () => mutate('mp_answer', { p_round: state.round, p_choice: letter }), choices);
      answer.dataset.answer = letter;
    } else {
      element('p', text, choices);
    }
  }
}

function table(caption, columns, rows) {
  const node = element('table', '');
  element('caption', caption, node);
  const heading = element('tr', '', element('thead', '', node));
  columns.forEach((column) => { element('th', column, heading).scope = 'col'; });
  const body = element('tbody', '', node);
  rows.forEach((cells) => {
    const row = element('tr', '', body);
    cells.forEach((cell) => element('td', cell, row));
  });
}

function showResults(state) {
  const { result } = state;
  const finished = state.phase === 'finished';
  if (!finished) {
    const choice = result.correct_choice;
    element('p', 'Bonne réponse · ' + choice + ' · ' + state.question.choices[choice]);
    table('Répartition des réponses', ['Choix', 'Réponses'], [
      ...letters.map((letter) => [letter, result.distribution[letter]]), ['Sans réponse', result.unanswered],
    ]);
  }
  table(finished ? 'Classement final' : 'Classement intermédiaire', ['Rang', 'Joueur', 'Points'],
    result.ranking.map((player) => [player.rank, playerName(player), player.score]));
  if (finished) {
    const statistics = result.question_stats ?? [];
    if (statistics.length) {
      table('Statistiques par question', ['Question', 'Bonnes réponses', 'Réponses données', 'Sans réponse'], statistics.map(({ round, distribution, correct_choice, unanswered }) => [
        round, distribution[correct_choice], Object.values(distribution).reduce((total, count) => total + count, 0), unanswered,
      ]));
    }
  }
}

function showHostControls(state) {
  if (state.mode === 'room' && state.phase !== 'finished') {
    button(projectionLink ? 'Rouvrir la projection' : 'Ouvrir la projection', async () => {
      const screen = window.open('about:blank', '_blank');
      if (!screen) {
        feedback.textContent = 'Autorisez l’ouverture d’une fenêtre pour la projection.';
        return;
      }
      screen.opener = null;
      if (!projectionLink) {
        const link = await mutate('mp_projection_link');
        if (link) {
          projectionLink = page({ projection: gameId });
          projectionLink.hash = new URLSearchParams({ token: link.token }).toString();
        }
      }
      if (projectionLink) screen.location.replace(projectionLink);
      else screen.close();
    });
  }
  if (state.phase === 'results') {
    button(state.round === state.question_count ? 'Afficher le classement final' : 'Question suivante',
      () => mutate('mp_next', { p_round: state.round }));
  }
  button('Fermer la partie', async () => {
    if (window.confirm('Fermer la partie pour tous les participants ?') && await mutate('mp_close')) {
      localStorage.removeItem(resumeKey);
      location.assign(page());
    }
  });
}

function render(state, syncClock = true) {
  const { server_now, deadline, ...display } = state;
  if (syncClock) {
    expiresAt = deadline ? performance.now() + (Date.parse(deadline) - Date.parse(server_now)) : 0;
  }
  snapshot = state;
  const nextSignature = JSON.stringify(display);
  if (signature === nextSignature) return;
  signature = nextSignature;
  feedback.textContent = '';
  content.replaceChildren();
  const host = Boolean(state.code);
  const player = !host && !projection;
  const pad = player && state.mode === 'room';
  document.body.classList.toggle('mp-pad', pad && state.phase !== 'lobby');
  document.querySelector('#navigation').hidden = projection || (pad && state.phase !== 'lobby');
  if (state.phase === 'lobby') showLobby(state, host);
  if (state.phase === 'question') {
    title.textContent = 'Question ' + state.round + ' / ' + state.question_count;
    showQuestion(state, player);
    if (player && state.answered) element('p', 'Réponse enregistrée.', content).setAttribute('role', 'status');
  }
  if (state.phase === 'results' || state.phase === 'finished') {
    title.textContent = state.phase === 'finished' ? 'Partie terminée' : (pad ? 'Manche terminée' : 'Correction · Question ' + state.round);
    if (pad && state.phase === 'results') element('p', 'Attendez la suite sur l’écran de projection.');
    if (pad && state.phase === 'finished') element('p', 'Le classement est affiché sur la projection.');
    if (!pad && state.phase === 'results' && state.question) showQuestion(state, false);
    if (!pad && state.result) showResults(state);
  }
  if (host) showHostControls(state);
  if (projection && document.fullscreenEnabled) {
    button('Basculer en plein écran', async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
      } catch {
        feedback.textContent = 'Le navigateur n’a pas activé le plein écran.';
      }
    });
  }
}

function tick() {
  clock.hidden = snapshot?.phase !== 'question';
  const seconds = Math.max(0, Math.ceil((expiresAt - performance.now()) / 1000));
  if (!clock.hidden) clock.textContent = seconds ? 'Temps restant · ' + seconds + ' s' : 'Temps écoulé';
  content.querySelectorAll('[data-answer]').forEach((answer) => {
    answer.disabled = !connected || busy || snapshot.answered || seconds === 0;
  });
}

async function readState() {
  if (reading || busy || stopped) return;
  reading = true;
  try {
    const args = { p_game_id: gameId };
    const state = projection
      ? await rpc('mp_projection', { ...args, p_token: token })
      : await rpc('mp_state', args);
    if (stopped) return;
    connected = true;
    if (resumeKey && localStorage.getItem(resumeKey) !== gameId) localStorage.setItem(resumeKey, gameId);
    connection.textContent = '';
    render(state);
  } catch (error) {
    connected = false;
    if (['MP_NOT_FOUND', 'MP_FORBIDDEN', 'MP_AUTH_REQUIRED'].includes(error.message)) {
      stopped = true;
      snapshot = null;
      content.replaceChildren();
      if (resumeKey && localStorage.getItem(resumeKey) === gameId && error.message !== 'MP_AUTH_REQUIRED') {
        localStorage.removeItem(resumeKey);
      }
      connection.textContent = '';
      showError(error);
      if (error.message === 'MP_AUTH_REQUIRED') showSignIn();
    } else {
      connection.textContent = 'Connexion interrompue. Reconnexion en cours…';
    }
  } finally {
    reading = false;
    tick();
    if (!stopped) timer = setTimeout(readState, 1000);
  }
}

async function mutate(name, extra = {}) {
  if (busy || !connected || stopped) return;
  busy = true;
  clearTimeout(timer);
  tick();
  // Let an in-flight read finish before changing server state.
  while (reading) await new Promise((resolve) => setTimeout(resolve, 25));
  clearTimeout(timer);
  try {
    if (stopped || !connected) return;
    const result = await rpc(name, { p_game_id: gameId, ...extra });
    if (name === 'mp_answer' && result.accepted) render({ ...snapshot, answered: true }, false);
    return result;
  } catch (error) {
    if (error.message !== 'MP_ALREADY_ANSWERED') showError(error);
  } finally {
    busy = false;
    if (name !== 'mp_close') await readState();
    else timer = setTimeout(readState, 1000);
    tick();
  }
}

async function initialise() {
  if (projection) {
    document.body.classList.add('mp-projection');
    document.querySelector('#navigation').hidden = true;
    title.textContent = 'Projection';
  }
  if ((gameId && !uuid.test(gameId)) || (projection && (!gameId || !token)) || (code && !/^[A-F0-9]{10}$/.test(code))) {
    connection.textContent = '';
    showError({ message: 'MP_NOT_FOUND' });
    return;
  }
  const enteringCode = !projection && !gameId && !requestedMode && !code;
  if (enteringCode) showJoin();
  connection.textContent = '';
  client = await initSupabase(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);
  if (projection) return readState();

  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  const user = data.session?.user;
  if (user) {
    resumeKey = 'cbq.multiplayer.' + user.id;
    client.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') location.reload();
    });
  }
  if (enteringCode) {
    const saved = user && localStorage.getItem(resumeKey);
    if (saved && uuid.test(saved)) {
      const link = element('a', 'Reprendre votre dernière partie');
      link.href = page({ game: saved });
    }
  } else if (!user) {
    if (code) element('p', 'Code de la partie ' + code);
    showSignIn();
  } else if (gameId) {
    return readState();
  } else if (requestedMode) {
    await showCreate();
  } else {
    showJoin(user);
  }
}

setInterval(tick, 200);
initialise().catch((error) => {
  connection.textContent = '';
  showError(error);
});
