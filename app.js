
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
let imageBusy = false;
let recognition = null;
let listening = false;
let finalTranscript = '';
let generatedImageUrl = null;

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

function createActionButton(label, symbol, action, title) {
  const button = document.createElement('button');
  button.type = 'button';
  button.title = title;
  button.setAttribute('aria-label', title);
  button.textContent = `${symbol} ${label}`;
  button.addEventListener('click', action);
  return button;
}

async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
    } else {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.append(area);
      area.select();

      const copied = document.execCommand('copy');
      area.remove();

      if (!copied) throw new Error('Copy failed');
    }

    setNotice('Copied to clipboard.');
  } catch (_) {
    setNotice('Could not copy automatically. Please select and copy the text.');
  }
}

function addResponseActions(row, text) {
  const actions = document.createElement('div');
  actions.className = 'message-actions';

  const like = createActionButton('Like', '👍', () => {
    const selected = like.classList.contains('selected');
    like.classList.toggle('selected', !selected);
    dislike.classList.remove('selected');
    like.setAttribute('aria-pressed', String(!selected));
    dislike.setAttribute('aria-pressed', 'false');
  }, 'Like this response');

  const dislike = createActionButton('Dislike', '👎', () => {
    const selected = dislike.classList.contains('selected');
    dislike.classList.toggle('selected', !selected);
    like.classList.remove('selected');
    dislike.setAttribute('aria-pressed', String(!selected));
    like.setAttribute('aria-pressed', 'false');
  }, 'Dislike this response');

  const share = createActionButton('Share', '↗', async () => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'OLYNTAQ AI response',
          text
        });
      } else {
        await copyText(text);
        setNotice('Sharing is unavailable here, so the response was copied instead.');
      }
    } catch (error) {
      if (error.name !== 'AbortError') {
        setNotice('Could not share this response.');
      }
    }
  }, 'Share this response');

  const copy = createActionButton('Copy', '▢', () => {
    copyText(text);
  }, 'Copy this response');

  actions.append(like, dislike, share, copy);
  row.append(actions);
}

function renderMessage(role, text, extraClass = '') {
  const row = document.createElement('div');
  row.className = `message ${role} ${extraClass}`;

  const icon = document.createElement('div');
  icon.className = 'message-icon';
  icon.textContent = role === 'user' ? 'Y' : 'O';
  icon.setAttribute(
    'aria-label',
    role === 'user' ? 'You' : 'OLYNTAQ AI'
  );

  const stack = document.createElement('div');
  stack.className = 'message-stack';

  const content = document.createElement('div');
  content.className = 'message-content';
  content.textContent = text;

  stack.append(content);
  row.append(icon, stack);
  messagesEl.append(row);

  if (role === 'assistant' && !extraClass.includes('typing')) {
    addResponseActions(stack, text);
  }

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

  if (temporary) resetChat();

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

  setNotice(
    temporary
      ? 'Temporary chat is on. This conversation will not be saved in this browser history.'
      : 'Your chats stay in this browser session unless you choose to save them.'
  );
});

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

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.error || 'The request failed. Please try again.');
    }

    const reply = String(data.reply || 'No response returned.');

    messages.push({ role: 'assistant', content: reply });

    typing.classList.remove('typing');
    typing.querySelector('.message-content').textContent = reply;
    addResponseActions(typing.querySelector('.message-stack'), reply);
  } catch (error) {
    typing.classList.remove('typing');
    typing.classList.add('toast-error');
    typing.querySelector('.message-content').textContent =
      error.message || 'Something went wrong. Please try again.';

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

/* Browser speech recognition */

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
    } catch (_) {}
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
      setNotice('Listening… Speak clearly. Your words will appear in the message box.');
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

      input.value = [originalText, finalTranscript + interimTranscript]
        .filter(Boolean)
        .join(' ')
        .trim();

      resizeInput();
    };

    recognition.onerror = event => {
      const errors = {
        'not-allowed': 'Microphone permission was denied. Allow microphone access in your browser settings.',
        'service-not-allowed': 'The browser speech recognition service is not allowed.',
        'audio-capture': 'No usable microphone was found on this device.',
        'no-speech': 'No speech was detected. Tap the microphone and try again.',
        'network': 'Speech recognition needs a network connection in this browser.',
        'aborted': 'Voice input was stopped.'
      };

      setNotice(errors[event.error] || `Voice input could not continue: ${event.error}.`);
    };

    recognition.onend = () => {
      listening = false;
      updateMicButton();

      setNotice(
        input.value.trim()
          ? 'Voice input ready. Review your message, then tap Send.'
          : 'Voice input stopped. Tap the microphone to try again.'
      );
    };

    recognition.start();
  } catch (_) {
    listening = false;
    updateMicButton();
    setNotice('Could not start voice input. Check browser microphone permissions and try again.');
  }
});

/* Image generation */

function setImageNotice(message, state = '') {
  const notice = $('#imageNotice');
  notice.textContent = message;
  notice.classList.toggle('error', state === 'error');
  notice.classList.toggle('success', state === 'success');
}

function releaseGeneratedImage() {
  if (generatedImageUrl) {
    URL.revokeObjectURL(generatedImageUrl);
    generatedImageUrl = null;
  }
}

$('#imageForm').addEventListener('submit', async event => {
  event.preventDefault();

  if (imageBusy) return;

  const prompt = $('#imagePrompt').value.trim();

  if (!prompt) {
    setImageNotice('Enter a description of the image you want to create.', 'error');
    return;
  }

  imageBusy = true;

  const button = $('#generateBtn');
  const status = $('#imageStatus');
  button.disabled = true;
  button.textContent = 'Creating image…';
  status.textContent = 'GENERATING';

  setImageNotice('OLYNTAQ AI is creating your image. This may take a little while.');

  try {
    const response = await fetch('/api/images/generations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, steps: 4 })
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || 'Image generation failed. Please try again.');
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();

    if (!contentType.startsWith('image/')) {
      throw new Error('The server did not return an image. Check the image API connection.');
    }

    const blob = await response.blob();

    if (!blob.size) {
      throw new Error('The image service returned an empty image.');
    }

    releaseGeneratedImage();
    generatedImageUrl = URL.createObjectURL(blob);

    const image = $('#generatedImage');
    image.onload = () => {
      setImageNotice('Your image is ready. Open it for a larger view or download it.', 'success');
    };
    image.onerror = () => {
      setImageNotice('The image was received but could not be displayed.', 'error');
    };

    image.src = generatedImageUrl;
    $('#imageFullLink').href = generatedImageUrl;
    $('#downloadImage').href = generatedImageUrl;
    $('#downloadImage').download =
      `olyntaq-image-${Date.now()}.${contentType.includes('jpeg') ? 'jpg' : contentType.includes('webp') ? 'webp' : 'png'}`;

    $('#imageResult').classList.remove('hidden');
    $('#imageResult').scrollIntoView({ behavior: 'smooth', block: 'start' });

    status.textContent = 'IMAGE READY';
    setImageNotice('Image received. Preparing preview…', 'success');
  } catch (error) {
    setImageNotice(error.message || 'Could not generate the image. Please try again.', 'error');
    status.textContent = 'IMAGE NOT READY';
  } finally {
    imageBusy = false;
    button.disabled = false;
    button.textContent = '✦ Create image';
  }
});

$('#closeImageResult').addEventListener('click', () => {
  $('#imageResult').classList.add('hidden');
});

$('#createAnotherImage').addEventListener('click', () => {
  $('#imagePrompt').focus();
  $('#imagePrompt').scrollIntoView({ behavior: 'smooth', block: 'center' });
});

/* Mobile viewport height */

function updateViewportHeight() {
  const height = window.visualViewport
    ? window.visualViewport.height
    : window.innerHeight;

  document.documentElement.style.setProperty('--visible-height', `${height}px`);
}

if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', updateViewportHeight);
  window.visualViewport.addEventListener('scroll', updateViewportHeight);
}

window.addEventListener('resize', updateViewportHeight);
updateViewportHeight();

window.addEventListener('beforeunload', releaseGeneratedImage);
