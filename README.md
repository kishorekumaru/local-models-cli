# local-models-cli

**local-models-cli is a model organiser and launcher for macOS.** It brings compatible models you’ve already downloaded through Ollama and GGUF models you use with llama.cpp into one list. It also recognises MLX models in your Hugging Face cache.

Run `local-models ls` to see your models and their available modes. Then use a name or ID to start a terminal chat, open a browser chat, generate an image or launch Claude Code from the same CLI.

**You handle installation and configuration separately.** The CLI doesn’t download models, install inference engines or change your Ollama or llama.cpp settings. It reads your existing files in place and uses llama.cpp to run compatible GGUF models, including those stored by Ollama.

## Dependencies

The CLI supports **macOS** and has no npm package dependencies. Install only the tools needed for your models.

| Task | Requirements |
| --- | --- |
| Install the CLI | Node.js and npm |
| List models with `local-models ls` | Python 3.9+ available as `python3` on your PATH. Listing uses only the Python standard library. |
| Chat with GGUF models, including compatible Ollama blobs | llama.cpp with `llama-cli` for terminal chat or `llama-server` for browser chat |
| Chat with MLX models | Apple Silicon and a Python environment with `mlx-lm`. Terminal chat uses `mlx_lm.chat` and browser chat imports `mlx_lm`. |
| Use `--claude` | Claude Code CLI (`claude` on PATH), a recent llama.cpp with the Anthropic Messages API, and a GGUF model that supports tool calls |
| Generate PNG images | Apple Silicon, a downloaded Ollama image model and an image-capable Ollama executable (tested with 0.32.5) |
| Open browser chat | A default web browser and the built-in macOS `open` command |
| Run tests from the repository | Node.js 20+ and Python 3.9+. Tests use simulated models. |

You need a compatible model downloaded locally to chat. The CLI reads existing files directly, so you can leave the Ollama server stopped. The Hugging Face CLI is optional.

## Install the organiser

```sh
npm install -g local-models-cli
local-models ls
```

### llama.cpp for GGUF models

If you use Homebrew, install llama.cpp with this command.

```sh
brew install llama.cpp
```

### MLX for Apple Silicon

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

## Generate an image locally

Use the ID shown by `local-models ls` for a model with the `image` mode. For FLUX.2 Klein 4B, run either command.

```sh
local-models run 4 --image
local-models run flux2-klein:4b --image
```

Each run suggests a random description locally. Press **Enter** to use it or type your own. To repeat an image, reuse the description as well as the seed, model, size and steps.

Press **Enter** at any prompt to use its default. Press **Ctrl+C** to cancel. Generation starts after the last prompt.

| Prompt | Default | Example |
| --- | --- | --- |
| Description | Random scene, style and colour palette | Watercolour of a blue teapot |
| Size | 1 (512×512 square) | 4 (768×512 landscape) |
| Steps | 4 for FLUX.2 Klein, 9 otherwise | 6 |
| Seed | Random, printed for reuse | 42 |
| Output folder | Current working directory (`pwd`) | `~/Pictures/Drafts` |

Enter a number from the size menu, or type dimensions directly (for example, `800x608`). Width comes first.

| Choice | Orientation | Pixels |
| --- | --- | --- |
| 1 | Square | 512×512 |
| 2 | Square | 1024×1024 |
| 3 | Portrait | 512×768 |
| 4 | Landscape | 768×512 |
| 5 | Portrait (9:16) | 576×1024 |
| 6 | Landscape (16:9) | 1024×576 |
| 7 | Custom | Enter width × height |

Press **Enter** at the output prompt to save in the directory where you ran the command. Enter a relative path such as `./images` to save in a subfolder.

Use dimensions divisible by 16 from 256 to 2048, 1–100 steps and a seed between 0 and 2147483647. The CLI creates the folder if needed, saves a uniquely named PNG and prints its path.

**Runtime compatibility**. Some Ollama releases, including 0.40.26, recognise image models but reject generation. The CLI reads the model’s advertised capabilities for the listing. To use a separate compatible build, keep its companion libraries alongside the executable and point this variable at it.

```sh
export LOCAL_MODELS_IMAGE_OLLAMA="/path/to/compatible/ollama"
```

The CLI checks this variable first, then `~/.local/share/local-models/ollama-0.32.5/ollama`, then `ollama` on PATH. It starts a temporary loopback server with cloud access and pruning disabled and stops it after generation. The npm package includes no model weights or Ollama binaries. See the [tested Ollama release](https://github.com/ollama/ollama/releases/tag/v0.32.5).

## Claude Code with a local model

From a project directory you trust, run one of these commands.

```sh
local-models run 5 --claude
local-models run qwen4 --claude
local-models run 1 --claude
```

The launcher starts a private llama-server on 127.0.0.1 with a temporary API key and a 32K context. It directs the Claude Code session to this server and stops it on exit. Your normal `claude` configuration stays unchanged. You do not need the standalone `claude-local` script.

By default the session uses manual permissions and the Read, Write, Edit, Glob and Grep tools. Review file changes before approving them. Shell execution is excluded by default. The working directory is not a security sandbox. The launcher uses `--bare`, which skips automatic CLAUDE.md discovery. Pass optional Claude Code arguments after `--`. These can change the defaults.

```sh
local-models run 5 --claude -- -p "Summarize the README in three lines"
```

Qwen4 Q4_K_M is the tested model. The listing shows Claude mode for GGUF files, but tool reliability depends on the model and its chat template. MLX models are unsupported in this mode.

## Discovery and IDs

The command scans Hugging Face snapshots under `~/.cache/huggingface/hub` for GGUF files and mlx-community configs. It also checks `~/.ollama/models` for manifests and uses GGUF blobs directly without Ollama templates. Set `HF_HUB_CACHE`, `HF_HOME` or `OLLAMA_MODELS` to change these locations. Discovery does not guarantee model compatibility. Models sharing a short name share one entry.

Default IDs are 1 for Inkling-2-Mini-IQ4_NL, 2 for Qwen3-Coder-30B, 3 for gemma2:2b, 4 for flux2-klein:4b and 5 for Qwen4-35B-A3B-Q4_K_M (`qwen4`). A split GGUF appears as one entry once all numbered parts are present. Other names receive generated IDs. To pin custom positive integer IDs, create `~/.config/local-models/ids.json` with unique values.

```json
{"inkling": 10, "qwen": 20}
```

Run `npm test` with Node.js 20+ to test discovery and command selection without loading model weights.
