const $ = s => document.querySelector(s);
const messagesEl = $('#messages'), welcome = $('#welcome'), form = $('#chatForm'), input = $('#messageInput'), sendBtn = $('#sendBtn');
let messages = [], temporary = false, busy = false;
function setMode(mode) {
  const image = mode === 'image';
  $('#chatView').classList.toggle('hidden', image); $('#imageView').classList.toggle('hidden', !image);
  $('#topTitle').textContent = image ? 'Create image' : 'Chat';
  document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.mode === mode));
  $('#sidebar').classList.remove('open');
}
document.querySelectorAll('.nav-item').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
$('#menuBtn').addEventListener('click', () => $('#sidebar').classList.toggle('open'));
function renderMessage(role, text, extraClass='') {
  const row = document.createElement('div'); row.className = `message ${role} ${extraClass}`;
  const icon = document.createElement('div'); icon.className = 'message-icon'; icon.textContent = role === 'user' ? 'Y' : 'O';
  const content = document.createElement('div'); content.className = 'message-content'; content.textContent = text;
  row.append(icon, content); messagesEl.append(row); return row;
}
function resetChat() { messages = []; messagesEl.replaceChildren(); welcome.classList.remove('hidden'); $('#privacyNote').textContent = temporary ? 'Temporary chat is on. This conversation will not be saved in this browser history.' : 'Your chats stay in this browser session unless you choose to save them.'; }
$('#newChat').addEventListener('click', resetChat);
$('#tempToggle').addEventListener('click', () => {
  temporary = !temporary; $('#tempToggle').setAttribute('aria-pressed', String(temporary));
  if (temporary) resetChat();
  $('#privacyNote').textContent = temporary ? 'Temporary chat is on. This conversation will not be saved in this browser history.' : 'Your chats stay in this browser session unless you choose to save them.';
  if (temporary) { const banner = document.createElement('div'); banner.className='temporary-banner'; banner.textContent='Temporary chat is on · This conversation is not saved to local history.'; banner.id='tempBanner'; const old=$('#tempBanner'); if(old) old.remove(); $('#chatView').prepend(banner); } else { const old=$('#tempBanner'); if(old) old.remove(); }
});
async function sendMessage(text) {
  text = text.trim(); if (!text || busy) return;
  busy = true; sendBtn.disabled = true; welcome.classList.add('hidden');
  messages.push({role:'user',content:text}); renderMessage('user', text);
  const typing = renderMessage('assistant','Thinking…','typing');
  input.value = ''; input.style.height = 'auto';
  try {
    const response = await fetch('/api/chat', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({messages}) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'The request failed.');
    const reply = String(data.reply || 'No response returned.'); messages.push({role:'assistant',content:reply});
    typing.classList.remove('typing'); typing.querySelector('.message-content').textContent = reply;
  } catch (err) {
    typing.classList.remove('typing'); typing.querySelector('.message-content').textContent = err.message || 'Something went wrong. Try again.'; typing.classList.add('toast-error');
    messages.pop();
  } finally { busy = false; sendBtn.disabled = false; input.focus(); }
}
form.addEventListener('submit', e => { e.preventDefault(); sendMessage(input.value); });
input.addEventListener('input', () => { input.style.height='auto'; input.style.height=Math.min(input.scrollHeight,170)+'px'; });
input.addEventListener('keydown', e => { if(e.key==='Enter' && !e.shiftKey){e.preventDefault();form.requestSubmit();} });
document.querySelectorAll('.suggestion').forEach(b => b.addEventListener('click', () => sendMessage(b.dataset.prompt)));
$('#imageForm').addEventListener('submit', e => { e.preventDefault(); const prompt=$('#imagePrompt').value.trim(); $('#imageNotice').textContent = prompt ? 'Your prompt is ready, but image generation is not connected yet. Once an image provider is configured, this button can generate the image.' : 'Enter a description of the image you want to create.'; });
