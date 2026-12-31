# local-models-cli

List downloaded models on macOS and start a terminal or browser chat using a short ID or name.

## Dependencies

The CLI supports **macOS** and has no npm package dependencies. Install only the tools needed for your models.

| Task | Requirements |
| --- | --- |
| Install the CLI | Node.js and npm |
| List models with `local-models ls` | Python 3.9+ available as `python3` on your PATH. Listing uses only the Python standard library. |
| Chat with GGUF models, including compatible Ollama blobs | llama.cpp with `llama-cli` for terminal chat or `llama-server` for browser chat |
| Chat with MLX models | Apple Silicon and a Python environment with `mlx-lm`. Terminal chat uses `mlx_lm.chat` and browser chat imports `mlx_lm`. |
| Open browser chat | A default web browser and the built-in macOS `open` command |
| Run tests from the repository | Node.js 20+ and Python 3.9+. Tests use simulated models. |

You need a compatible model downloaded locally to chat. The CLI reads existing files directly, so you can leave the Ollama server stopped. The Hugging Face CLI is optional.

## Install

```sh
npm install -g local-models-cli
local-models ls
```

### GGUF setup

If you use Homebrew, install llama.cpp with this command.

```sh
brew install llama.cpp
```

### MLX setup

Create a virtual environment using a Python version supported by `mlx-lm`.

```sh
python3 -m venv "$HOME/.venvs/local-models"
export LOCAL_MODELS_VENV="$HOME/.venvs/local-models"
"$LOCAL_MODELS_VENV/bin/python" -m pip install mlx-lm
```

To reuse this environment in new terminals, add the `export` line to your shell profile (for example, `~/.zshrc`). If you already have an MLX environment, set `LOCAL_MODELS_VENV` to its directory or activate it. When the variable is unset, the CLI looks for `mlx_lm.chat` on PATH and falls back to `~/works/.venv`.

## Use

```sh
local-models ls
local-models run 1 --chat
local-models run inkling --browser
local-models run 2 --browser
local-models run gemma2:2b --chat
```

Use IDs shown by the list on your machine. Browser mode opens a loopback URL on a free port. Keep the terminal open and press Ctrl+C to stop. GGUF uses llama-cli or llama-server. MLX uses mlx_lm.chat or a basic local web interface with a 2,048-token reply limit.

## Discovery and IDs

The command scans Hugging Face snapshots under `~/.cache/huggingface/hub` for GGUF files and mlx-community configs. It also checks `~/.ollama/models` for manifests and uses GGUF blobs directly without Ollama templates. Set `HF_HUB_CACHE`, `HF_HOME` or `OLLAMA_MODELS` to change these locations. Discovery does not guarantee model compatibility. Models sharing a short name share one entry. Image generation is unsupported.

Default IDs are 1 for Inkling-2-Mini-IQ4_NL, 2 for Qwen3-Coder-30B, 3 for gemma2:2b and 4 for flux2-klein:4b. Other names receive generated IDs. To pin custom positive integer IDs, create `~/.config/local-models/ids.json` with unique values.

```json
{"inkling": 10, "qwen": 20}
```

Run `npm test` with Node.js 20+ to test discovery and command selection without loading model weights.
