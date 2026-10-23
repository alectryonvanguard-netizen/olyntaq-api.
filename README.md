# OLYNTAQ AI website starter

A mobile-friendly public website starter with Chat and Create Image screens. It does not replace or modify the existing OLYNTAQ API service. No Firebase is used.

## Features
- Responsive dark OLYNTAQ AI chat interface
- Server-side Node.js proxy to `https://olyntaq-api.onrender.com/v1/chat/completions`
- Temporary-chat toggle that avoids browser local-storage/history persistence (it cannot erase server/provider logs)
- Create Image screen placeholder, ready for a future image-generation provider
- API credentials are read from server environment variables and never embedded in browser JavaScript

## Deploy as a separate Render Web Service
1. Upload this project to a **new repository** in GitHub. Do not overwrite your API repository or Render API service.
2. In Render, create a new **Web Service** connected to this website repository.
3. Runtime: Node. Build command can be blank (or `npm install`); start command: `npm start`.
4. Add environment variables in the new website service:
   - `OLYNTAQ_API_BASE_URL` = `https://olyntaq-api.onrender.com`
   - `OLYNTAQ_CLIENT_API_KEY` = the client key already accepted by your existing API's `OLYNTAQ_API_KEYS` setting
5. Deploy and test the website's Chat tab.

Keep `OLYNTAQ_CLIENT_API_KEY` secret. Never put it into `public/app.js`, HTML, or CSS. The existing API service is not changed by this project.

## Important before a public launch
This is a starter, not a finished multi-user production platform. Add rate limiting, abuse controls, privacy policy, and usage limits before sharing widely; otherwise a public endpoint could incur unexpected model usage. Temporary chat here means the browser does not save chat history; requests still pass through your server and AI provider. Configure provider/server log retention separately if you need stronger privacy guarantees.

## Image generation
The image screen is UI-only at present. The configured NVIDIA Nemotron model in the existing API is a chat model; a separate image-generation provider and secure server-side integration are required for real image output.

## Custom domain
After deployment, add `olyntaq.com` under the new Render service's Custom Domains, then follow the DNS records Render provides at your domain registrar. Check that the domain is available and register it first if needed. This project does not register the domain automatically.
