# AskFlow CLI

Check a questionnaire, open a local preview, or publish a review to an AskFlow server.
Requires Node.js 24 or later.

```sh
npx @askflow/cli --help
```

For regular use, install the `askflow` command.

```sh
npm install -g @askflow/cli
askflow validate review.json
askflow preview review.json
```

Save this example as `review.json` to try it.

```json
{
  "schemaVersion": 1,
  "title": "Release review",
  "sections": [
    {
      "id": "launch",
      "title": "Launch",
      "questions": [{ "id": "owner", "title": "Who will handle the launch?", "type": "text" }]
    }
  ]
}
```

Open the printed URL on the same computer. Local preview needs no server or API key.
Answers are temporary. Stop the preview with Ctrl+C.

To manage shared reviews, run `askflow init` and enter your AskFlow server's HTTPS origin.
Set `ASKFLOW_API_KEY` in your terminal, then use `askflow publish review.json`.
Everyone with the returned share link can read participant replies. Keep the API key private.

See the [project guide](https://github.com/dpbs-715/AskFlow#readme) for server setup,
question formats, and how to compare responses and confirm decisions.
