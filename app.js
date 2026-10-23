
const $ = s => document.querySelector(s);

const messagesEl = $('#messages');
const welcome = $('#welcome');
const form = $('#chatForm');
const input = $('#messageInput');
const sendBtn = $('#sendBtn');
const micBtn = $('#micBtn');

let messages = [];
let temporary = false;
let busy = false;
let recognition = null;
let listening = false;

function setMode(mode) {
  const image = mode === 'image';

  $('#chatView').classList.toggle('hidden', image);
  $('#imageView').classList.toggle('hidden', !image);
  $('#topTitle').textContent = image ? 'Create image' : 'Chat';

  document.querySelectorAll('.nav-item').forEach(button => {
    button.classList.toggle('active', button.dataset.mode === mode);
  });

  $('#sidebar').classList.remove('open');
}

document.querySelectorAll('.nav-item').forEach(button => {
  button.addEventListener('click', () => setMode(button.dataset.mode));
});

$('#menuBtn').addEventListener('click', () => {
  $('#sidebar').classList.toggle('open');
});

function renderMessage(role, text, extraClass = '') {
  const row = document.createElement('div');
  row.className = `message ${role} ${extraClass}`;

  const icon = document.createElement('div');
  icon.className = 'message-icon';
  icon.textContent = role === 'user' ? 'Y' : 'O';

  const content = document.createElement('div');
  content.className = 'message-content';
  content.textContent = text;

  row.append(icon, content);
  messagesEl.append(row);

  return row;
}

function resetChat() {
  stopListening();
  messages = [];
  messagesEl.replaceChildren();
  welcome.classList.remove('hidden');

  $('#privacyNote').textContent = temporary
    ? 'Temporary chat is on. This conversation will not be saved in this browser history.'
    : 'Your chats stay in this browser session unless you choose to save them.';
}

$('#newChat').addEventListener('click', resetChat);

$('#tempToggle').addEventListener('click', () => {
  temporary = !temporary;

  $('#tempToggle').setAttribute('aria-pressed', String(temporary));

  if (temporary) resetChat();

  $('#privacyNote').textContent = temporary
    ? 'Temporary chat is on. This conversation will not be saved in this browser history.'
    : 'Your chats stay in this browser session unless you choose to save them.';

  const oldBanner = $('#tempBanner');
  if (oldBanner) oldBanner.remove();

  if (temporary) {
    const banner = document.createElement('div');
    banner.className = 'temporary-banner';
    banner.id = 'tempBanner';
    banner.textContent =
      'Temporary chat is on · This conversation is not saved to local history.';
    $('#chatView').prepend(banner);
  }
});

function resizeInput() {
  input.style.height = 'auto';
  input.style.height = Math.min(input.scrollHeight, 170) + 'px';
}

async function sendMessage(text) {
  text = text.trim();

  if (!text || busy) return;

  stopListening();
  busy = true;
  sendBtn.disabled = true;
  welcome.classList.add('hidden');

  messages.push({ role: 'user', content: text });
  renderMessage('user', text);

  const typing = renderMessage('assistant', 'Thinking…', 'typing');

  input.value = '';
  resizeInput();

  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'The request failed.');
    }

    const reply = String(data.reply || 'No response returned.');

    messages.push({ role: 'assistant', content: reply });

    typing.classList.remove('typing');
    typing.querySelector('.message-content').textContent = reply;
  } catch (err) {
    typing.classList.remove('typing');
    typing.querySelector('.message-content').textContent =
      err.message || 'Something went wrong. Try again.';
    typing.classList.add('toast-error');

    messages.pop();
  } finally {
    busy = false;
    sendBtn.disabled = false;
  }
}

form.addEventListener('submit', event => {
  event.preventDefault();
  sendMessage(input.value);
});

input.addEventListener('input', resizeInput);

input.addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    form.requestSubmit();
  }
});

document.querySelectorAll('.suggestion').forEach(button => {
  button.addEventListener('click', () => sendMessage(button.dataset.prompt));
});

// Voice input: uses the browser's speech recognition support.
const SpeechRecognition =
  window.SpeechRecognition || window.webkitSpeechRecognition;

function stopListening() {
  if (recognition && listening) {
    try {
      recognition.stop();
    } catch (_) {
      // Recognition may already have stopped.
    }
  }

  listening = false;

  if (micBtn) {
    micBtn.classList.remove('listening');
    micBtn.setAttribute('aria-pressed', 'false');
    micBtn.setAttribute('aria-label', 'Start voice input');
    micBtn.title = 'Speak your message';
  }
}

if (micBtn) {
  if (!SpeechRecognition) {
    micBtn.title = 'Voice input is not supported by this browser';
  }

  micBtn.addEventListener('click', () => {
    if (!SpeechRecognition) {
      $('#privacyNote').textContent =
        'Voice input is not supported here. Try a browser that supports speech recognition.';
      return;
    }

    if (listening) {
      stopListening();
      return;
    }

    try {
      recognition = new SpeechRecognition();
      recognition.lang = navigator.language || 'en-US';
      recognition.continuous = false;
      recognition.interimResults = true;

      let finalTranscript = '';

      recognition.onstart = () => {
        listening = true;
        micBtn.classList.add('listening');
        micBtn.setAttribute('aria-pressed', 'true');
        micBtn.setAttribute('aria-label', 'Stop voice input');
        micBtn.title = 'Listening…';
        $('#privacyNote').textContent =
          'Listening… Speak clearly, then review your message before sending.';
      };

      recognition.onresult = event => {
        let interimTranscript = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcript = event.results[i][0].transcript;

          if (event.results[i].isFinal) {
            finalTranscript += transcript + ' ';
          } else {
            interimTranscript += transcript;
          }
        }

        input.value = (finalTranscript + interimTranscript).trimStart();
        resizeInput();
      };

      recognition.onerror = event => {
        const messages = {
          'not-allowed': 'Microphone permission was denied. Allow microphone access in your browser settings.',
          'audio-capture': 'No usable microphone was found.',
          'no-speech': 'No speech was detected. Tap the microphone and try again.',
          'network': 'Speech recognition needs a network connection in this browser.'
        };

        $('#privacyNote').textContent =
          messages[event.error] || `Voice input error: ${event.error}.`;
      };

      recognition.onend = () => {
        listening = false;
        micBtn.classList.remove('listening');
        micBtn.setAttribute('aria-pressed', 'false');
        micBtn.setAttribute('aria-label', 'Start voice input');
        micBtn.title = 'Speak your message';

        if (input.value.trim()) {
          $('#privacyNote').textContent =
            'Voice input ready. Review your message, then tap Send.';
        }
      };

      recognition.start();
    } catch (_) {
      stopListening();
      $('#privacyNote').textContent =
        'Could not start voice input. Check browser microphone permissions and try again.';
    }
  });
}

$('#imageForm').addEventListener('submit', event => {
  event.preventDefault();

  const prompt = $('#imagePrompt').value.trim();

  $('#imageNotice').textContent = prompt
    ? 'Your prompt is ready, but image generation is not connected yet.'
    : 'Enter a description of the image you want to create.';
});

// Keep the header and composer usable when a mobile keyboard opens.
function updateViewportHeight() {
  if (window.visualViewport) {
    document.documentElement.style.setProperty(
      '--visible-height',
      `${window.visualViewport.height}px`
    );
  }
}

if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', updateViewportHeight);
  window.visualViewport.addEventListener('scroll', updateViewportHeight);
}

window.addEventListener('resize', updateViewportHeight);
updateViewportHeight();
