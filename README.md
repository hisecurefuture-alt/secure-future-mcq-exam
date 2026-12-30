# Secure Future · Business Economics Mock Examination

A no-dependency, static computer-based test for CA Foundation Business Economics, hosted by **SECURE FUTURE** and presented by **LOVE Pandey**. The project is built with HTML, CSS and vanilla JavaScript and can be served directly by GitHub Pages.

## Run locally

Open `index.html` in a browser, or serve this directory with any static file server. No build step, account, API key or backend is needed.

## Question bank

Edit `questions.js` to add or change a question. Each question is an array:

```js
["Question text", ["Option A", "Option B", "Option C", "Option D"], 0, "Explanation shown after submission.", "Topic"]
```

The correct-option index is zero-based (`0` through `3`). Every question must have exactly four options and a non-empty explanation. The interface derives its question count and palette from this array.

## Examination behavior

- 100-minute overall timer and a 30-second timer for the current question.
- Moving between questions resets the current-question timer.
- A question timer advances to the next question; timeout on the final question submits automatically.
- The overall timer submits the paper automatically when it expires.
- Responses and review marks remain in memory for the active page session; no candidate data is sent to a server.
- Results show the score, attempted count, correct answer, and explanation for each question.

## GitHub Pages

The workflow in `.github/workflows/pages.yml` deploys the repository root to GitHub Pages whenever a commit is pushed to `main`. Enable **Settings → Pages → Build and deployment → Source: GitHub Actions** once for the repository.
