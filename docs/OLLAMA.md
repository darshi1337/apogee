# Local Ollama Setup Guide

Local Ollama mode connects Apogee directly to an Ollama instance on your own computer. You can run bigger models (4 billion to 8 billion+ parameters). All text analysis stays private.

## How It Works

Apogee talks directly to Ollama over HTTP (`http://127.0.0.1:11434`). It needs no other program.

## Step 1: Install Ollama

Install Ollama for your computer:

- **macOS**: Download the installer from [https://ollama.com/download](https://ollama.com/download) or use `brew install ollama` with Homebrew.

- **Windows**: Download and run the setup installer from [https://ollama.com/download](https://ollama.com/download).

- **Linux**: Use the terminal to install: `curl -fsSL https://ollama.com/install.sh | sh`.

## Step 2: Pull Your Models

Open your terminal. Get the AI models for summaries and answers:

```bash
ollama pull gemma3:4b
ollama pull qwen3:8b
ollama pull mistral:latest
ollama pull llama3.1:8b
```

## Step 3: Configure Apogee Settings

1. Open Apogee by clicking the extension icon.
2. Click the gear icon to open **Settings**.
3. Under **AI Provider**, choose **Local Ollama**.
4. Set the host field to `http://127.0.0.1:11434`. Change it only if you changed the port that Ollama uses.
5. Pick your desired model from the **Local LLM** dropdown list.

## Automatic CORS Handling

Apogee connects to Ollama with no extra settings:

- **Header Stripping Rule**: Apogee removes the `Origin` header from its own requests sent to `127.0.0.1`, `localhost`, and the IPv6 loopback `[::1]`. A runtime session rule scopes this to Apogee's own non-tab requests with no broad static fallback, protecting websites and other local services. The same rule works with llama.cpp.

- **Zero OLLAMA_ORIGINS Setup**: Requests carry no `Origin` header, so Ollama needs no `OLLAMA_ORIGINS="*"` environment variable.

- **Security Sandboxing**: This rule touches only requests from Apogee itself. It keeps your computer safe from other programs on it.

## Dynamic Model Discovery

When Local Ollama mode is active, Apogee checks the local `/api/tags` endpoint of Ollama. It finds all installed models. Any new model from `ollama pull` appears in Apogee settings on its own.

## Model Lifecycle

- **Ollama models**: Apogee never downloads or unloads Ollama models; pull them yourself with `ollama pull`. Chat requests send `keep_alive: "5m"`, so the Ollama server unloads the model after 5 idle minutes.
- **Search and Ask embeddings (`all-MiniLM-L6-v2`)**: Nothing loads at install or startup. The embedding model downloads on first use (the first past-summaries search, or an Ask/grounding run on a long page) and is cached in the browser cache for reuse. This applies even in Local Ollama mode.
- **In-browser engines**: In-browser engines (WebLLM and Transformers.js) download on the first run that needs them, not at install or startup, and are cached in the browser cache. They unload 60 seconds after a run finishes to free model memory, then reload from the browser cache on the next run without re-downloading. This does not free the embeddings model or delete cached weights on disk.
- **Offscreen document (Chromium)**: Closes after 5 idle minutes with no popup open, which also frees the embeddings model if it was loaded there.

See the [Model Reference](MODELS.md) for details on in-browser models.
