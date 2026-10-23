
const $ = selector => document.querySelector(selector);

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
let finalTranscript = '';

function setNotice(message) {
  $('#privacyNote').textContent = message;
}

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

function resizeInput() {
  input.style.height = 'auto';
  input.style.height = Math.min(input.scrollHeight, 170) + 'px';
}

function resetChat() {
  stopListening();

  messages = [];
  messagesEl.replaceChildren();
  welcome.classList.remove('hidden');

  setNotice(
    temporary
      ? 'Temporary chat is on. This conversation will not be saved in this browser history.'
      : 'Your chats stay in this browser session unless you choose to save them.'
  );
}

$('#newChat').addEventListener('click', resetChat);

$('#tempToggle').addEventListener('click', () => {
  temporary = !temporary;

  $('#tempToggle').setAttribute('aria-pressed', String(temporary));

  if (temporary) {
    resetChat();
  }

  const oldBanner = $('#tempBanner');

  if (oldBanner) {
    oldBanner.remove();
  }

  if (temporary) {
    const banner = document.createElement('div');
    banner.className = 'temporary-banner';
    banner.id = 'tempBanner';
    banner.textContent =
      'Temporary chat is on · This conversation is not saved to local history.';

    $('#chatView').prepend(banner);
  }

  setNotice(
    temporary
      ? 'Temporary chat is on. This conversation will not be saved in this browser history.'
      : 'Your chats stay in this browser session unless you choose to save them.'
  );
});

async function sendMessage(text) {
  text = text.trim();

  if (!text || busy) {
    return;
  }

  stopListening();

  busy = true;
  sendBtn.disabled = true;
  welcome.classList.add('hidden');

  messages.push({
    role: 'user',
    content: text
  });

  renderMessage('user', text);

  const typing = renderMessage('assistant', 'Thinking…', 'typing');

  input.value = '';
  resizeInput();

  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        messages: messages
      })
    });

    let data;

    try {
      data = await response.json();
    } catch (_) {
      throw new Error('The server returned an invalid response. Please try again.');
    }

    if (!response.ok) {
      throw new Error(data.error || 'The request failed. Please try again.');
    }

    const reply = String(data.reply || 'No response returned.');

    messages.push({
      role: 'assistant',
      content: reply
    });

    typing.classList.remove('typing');
    typing.querySelector('.message-content').textContent = reply;
  } catch (error) {
    typing.classList.remove('typing');

    typing.querySelector('.message-content').textContent =
      error.message || 'Something went wrong. Please try again.';

    typing.classList.add('toast-error');

    // Remove the failed user message from the request history.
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
  button.addEventListener('click', () => {
    sendMessage(button.dataset.prompt);
  });
});

// Voice input uses speech recognition provided by the browser.
const SpeechRecognition =
  window.SpeechRecognition || window.webkitSpeechRecognition;

function updateMicButton() {
  micBtn.classList.toggle('listening', listening);
  micBtn.setAttribute('aria-pressed', String(listening));
  micBtn.setAttribute(
    'aria-label',
    listening ? 'Stop voice input' : 'Start voice input'
  );
  micBtn.title = listening ? 'Listening — tap to stop' : 'Speak your message';
}

function stopListening() {
  if (recognition && listening) {
    try {
      recognition.stop();
    } catch (_) {
      // The browser may have already stopped recognition.
    }
  }

  listening = false;
  updateMicButton();
}

if (!SpeechRecognition) {
  micBtn.title = 'Voice input is not supported by this browser';
}

micBtn.addEventListener('click', () => {
  if (!SpeechRecognition) {
    setNotice(
      'Voice input is not supported by this browser. Try a browser that supports speech recognition.'
    );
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

    finalTranscript = '';
    const originalText = input.value.trim();

    recognition.onstart = () => {
      listening = true;
      updateMicButton();

      setNotice(
        'Listening… Speak clearly. Your words will appear in the message box.'
      );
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

      const spokenText = (finalTranscript + interimTranscript).trim();
      input.value = [originalText, spokenText].filter(Boolean).join(' ');
      resizeInput();
    };

    recognition.onerror = event => {
      const errors = {
        'not-allowed':
          'Microphone permission was denied. Allow microphone access in your browser settings.',
        'service-not-allowed':
          'The browser speech recognition service is not allowed.',
        'audio-capture':
          'No usable microphone was found on this device.',
        'no-speech':
          'No speech was detected. Tap the microphone and try again.',
        'network':
          'Speech recognition needs a network connection in this browser.',
        'aborted':
          'Voice input was stopped.'
      };

      setNotice(
        errors[event.error] || `Voice input could not continue: ${event.error}.`
      );
    };

    recognition.onend = () => {
      listening = false;
      updateMicButton();

      if (input.value.trim()) {
        setNotice('Voice input ready. Review your message, then tap Send.');
      } else {
        setNotice(
          'Voice input stopped. Tap the microphone to try again.'
        );
      }
    };

    recognition.start();
  } catch (_) {
    listening = false;
    updateMicButton();

    setNotice(
      'Could not start voice input. Check browser microphone permissions and try again.'
    );
  }
});

// Keep the visible layout height in sync when the mobile keyboard opens.
function updateViewportHeight() {
  if (!window.visualViewport) {
    document.documentElement.style.setProperty(
      '--visible-height',
      `${window.innerHeight}px`
    );
    return;
  }

  document.documentElement.style.setProperty(
    '--visible-height',
    `${window.visualViewport.height}px`
  );
}

if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', updateViewportHeight);
  window.visualViewport.addEventListener('scroll', updateViewportHeight);
}

window.addEventListener('resize', updateViewportHeight);
updateViewportHeight();

// Image generation is not connected yet.
$('#imageForm').addEventListener('submit', event => {
  event.preventDefault();

  const prompt = $('#imagePrompt').value.trim();

  $('#imageNotice').textContent = prompt
    ? 'Your prompt is ready, but image generation is not connected yet.'
    : 'Enter a description of the image you want to create.';
});
