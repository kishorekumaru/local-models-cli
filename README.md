# local-models-cli

List downloaded models on macOS and start a terminal or browser chat using a short ID or name.

## Install

Requires npm and Python 3.9+ on PATH. npm installs the Python command directly. Install the inference tools separately.

```sh
npm install -g github:kishorekumaru/local-models-cli
local-models ls
```

For GGUF models, install llama.cpp with `brew install llama.cpp`. For MLX on Apple Silicon, install `mlx-lm` in a Python environment and activate it or point `LOCAL_MODELS_VENV` at the environment directory. The CLI also checks `~/works/.venv` when mlx_lm.chat is absent from PATH.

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
