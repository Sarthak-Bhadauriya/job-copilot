# JobCopilot Chrome Extension

JobCopilot is a Chrome extension popup built with React + TypeScript + Vite, paired with a Node.js backend that holds the OpenAI key securely on the server.

## What this setup gives you

- users do not need to enter the OpenAI API key in the extension
- AI requests go through your hosted backend
- after deployment, the extension can be used like a normal extension
- no `npm run server` is needed on each user laptop

## Features

- compact popup dashboard
- built-in job search launcher for LinkedIn, Naukri, and Indeed
- preferred sites multi-select to open multiple search tabs at once
- search filters for role, location, experience, and opportunity type
- resume version selector for frontend, fullstack, and internship profiles
- detect the current job from the active browser tab
- AI cover letter, interview prep, resume tips, and company summary
- application tracker
- browser-persisted profile and search state

## One-time backend deployment on Render

1. Push this project to GitHub.
2. Create a Render account and choose `New Web Service`.
3. Connect the GitHub repo.
4. Render will detect `render.yaml`.
5. Add the environment variable:

```bash
OPENAI_API_KEY=your_real_openai_key
```

6. Deploy the service.
7. After deploy, Render will give you a URL like:

```bash
https://jobcopilot-backend.onrender.com
```

## Connect the extension to the deployed backend

1. Open [public/app-config.json](c:\Users\thsar\OneDrive\Desktop\Job%20Copilot\public\app-config.json)
2. Replace:

```json
{
  "backendUrl": "https://your-jobcopilot-backend.onrender.com"
}
```

with your real Render backend URL.

3. Build the extension:

```bash
npm.cmd run build
```

4. Load or reload the `dist` folder in `chrome://extensions`.

Now the extension will use the hosted backend by default.

## Local development

Install dependencies:

```bash
npm install
```

To run backend locally:

1. Copy `.env.example` to `.env`
2. Put your OpenAI key in `.env`
3. Start the backend:

```bash
npm.cmd run server
```

To build the extension:

```bash
npm.cmd run build
```

## Load in Chrome

1. Open `chrome://extensions`
2. Turn on `Developer mode`
3. Click `Load unpacked`
4. Select the `dist` folder from this project

## Important files

- [server/index.js](c:\Users\thsar\OneDrive\Desktop\Job%20Copilot\server\index.js) -> backend proxy for OpenAI requests
- [render.yaml](c:\Users\thsar\OneDrive\Desktop\Job%20Copilot\render.yaml) -> Render deployment config
- [public/app-config.json](c:\Users\thsar\OneDrive\Desktop\Job%20Copilot\public\app-config.json) -> default backend URL used by the extension
- [public/manifest.json](c:\Users\thsar\OneDrive\Desktop\Job%20Copilot\public\manifest.json) -> Chrome extension manifest
- [\.env.example](c:\Users\thsar\OneDrive\Desktop\Job%20Copilot\.env.example) -> local backend env template

## Resulting user flow

1. install extension
2. open popup
3. search jobs or detect a job page
4. use AI features directly

No local backend command is needed after you deploy the backend once.
