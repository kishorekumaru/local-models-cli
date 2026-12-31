"""Interactive local image generation for Ollama image manifests."""
import base64
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import socket
import subprocess
import tempfile
import time
import urllib.error
import urllib.request


def number(label, default, low, high):
    while True:
        value = input(f"{label} [{default}]: ").strip()
        if not value:
            return default
        if value.isdecimal() and len(value) <= 10 and low <= int(value) <= high:
            return int(value)
        print(f"Enter a whole number from {low} to {high}.")


SIZES = (
    ("Square", 512, 512),
    ("Square", 1024, 1024),
    ("Portrait", 512, 768),
    ("Landscape", 768, 512),
    ("Portrait", 576, 1024),
    ("Landscape", 1024, 576),
)


def choose_size():
    print("Image size (width × height)")
    for i, (label, width, height) in enumerate(SIZES, 1):
        print(f"  {i}. {label:<10} {width}×{height}")
    custom = str(len(SIZES) + 1)
    print(f"  {custom}. Custom")
    while True:
        size = input("Choose a number or enter dimensions [1]: ").strip() or "1"
        if size in {str(i) for i in range(1, len(SIZES) + 1)}:
            return SIZES[int(size) - 1][1:]
        if size == custom:
            size = input("Custom width x height [512x512]: ").strip() or "512x512"
        match = re.fullmatch(r"([0-9]{3,4})\s*[xX×]\s*([0-9]{3,4})", size)
        if match:
            width, height = map(int, match.groups())
            if all(256 <= n <= 2048 and n % 16 == 0 for n in (width, height)):
                return width, height
        print(f"Choose 1–{custom} or enter dimensions from 256 to 2048 in multiples of 16.")


def random_description():
    scenes = (
        "A red fox crossing a snowy meadow", "A bookshop inside a giant tree",
        "A sailboat passing a coastal lighthouse", "A night market in a floating city",
        "A vintage scooter outside a flower shop", "A glass greenhouse filled with orchids",
        "A miniature railway winding through a canyon", "A kingfisher diving into a stream",
        "A robot tending a rooftop garden", "A mountain lake surrounded by pine trees",
        "A ceramic teapot beside a rainy window", "A hot air balloon over terraced hills",
        "A stone bridge covered in wisteria", "A red panda resting on a branch",
        "A tiny village built on the back of a turtle", "A violin in an empty concert hall",
    )
    styles = ("watercolour painting", "cinematic photograph", "paper-cut illustration",
              "detailed ink drawing", "oil painting", "clay diorama", "retro travel poster")
    moods = ("warm amber highlights", "soft pastel colours", "deep blue shadows",
             "a bold emerald and gold palette", "muted earth tones", "dramatic contrast")
    return ", ".join(secrets.choice(group) for group in (scenes, styles, moods))


def settings(model):
    default = random_description()
    prompt = input(f"Description [{default}]: ").strip() or default
    width, height = choose_size()
    steps = number("Steps", 4 if "flux2-klein" in model else 9, 1, 100)
    seed = number("Seed", "random", 0, 2147483647)
    if seed == "random":
        seed = secrets.randbelow(2147483648)
    folder = Path(input(f"Output folder [{Path.cwd()}]: ").strip() or ".").expanduser().absolute()
    return dict(model=model, prompt=prompt, width=width, height=height,
                steps=steps, options={"seed": seed}, stream=False), folder


def generate(payload, models_dir):
    fallback = Path.home() / ".local/share/local-models/ollama-0.32.5/ollama"
    binary = os.getenv("LOCAL_MODELS_IMAGE_OLLAMA") or (str(fallback) if fallback.is_file() else "ollama")
    if not shutil.which(binary):
        raise ValueError("Set LOCAL_MODELS_IMAGE_OLLAMA to an image-capable Ollama executable (tested with 0.32.5).")
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        host = f"127.0.0.1:{sock.getsockname()[1]}"
    env = dict(os.environ, OLLAMA_HOST=host, OLLAMA_NO_CLOUD="1", OLLAMA_NOPRUNE="1",
               OLLAMA_MODELS=str(models_dir.resolve()), OLLAMA_ORIGINS="")
    client = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    url = f"http://{host}/api/"
    with tempfile.TemporaryFile() as log:
        server = subprocess.Popen([binary, "serve"], env=env, stdout=log, stderr=log,
                                  start_new_session=True)
        try:
            deadline = time.monotonic() + 45
            while time.monotonic() < deadline:
                if server.poll() is not None:
                    log.seek(0)
                    raise ValueError("Ollama startup failed. " + log.read().decode(errors="replace")[-400:])
                try:
                    with client.open(url + "version", timeout=1) as response:
                        if response.status == 200:
                            break
                except OSError:
                    pass
                time.sleep(.25)
            else:
                raise ValueError("Timed out starting Ollama.")
            request = urllib.request.Request(url + "generate", data=json.dumps(payload).encode(),
                                             headers={"Content-Type": "application/json"})
            try:
                with client.open(request, timeout=900) as response:
                    data = json.load(response)
            except urllib.error.HTTPError as exc:
                raise ValueError(f"{exc.read().decode(errors='replace')[:400]} "
                                 "Check the model and LOCAL_MODELS_IMAGE_OLLAMA. Tested with Ollama 0.32.5.") from exc
            if not data.get("image"):
                raise ValueError(data.get("error") or "No image returned by Ollama.")
            png = base64.b64decode(data["image"], validate=True)
            if not png.startswith(b"\x89PNG\r\n\x1a\n"):
                raise ValueError("Ollama did not return a PNG.")
            return png
        finally:
            server.terminate()
            try:
                server.wait(timeout=8)
            except subprocess.TimeoutExpired:
                server.kill()
                server.wait()


def run_image(model, models_dir):
    try:
        print(f"{model} · Press Enter to use each default. Ctrl+C cancels.")
        payload, folder = settings(model)
        folder.mkdir(parents=True, exist_ok=True)
        print(f"Generating {payload['width']}x{payload['height']} with seed {payload['options']['seed']}…", flush=True)
        png = generate(payload, models_dir)
        with tempfile.NamedTemporaryFile(dir=folder, prefix=time.strftime("image-%Y%m%d-%H%M%S-"),
                                         suffix=".png", delete=False) as output:
            output.write(png)
        print(f"Saved {output.name}")
    except (EOFError, KeyboardInterrupt):
        raise SystemExit("Image generation cancelled.")
    except (OSError, ValueError) as exc:
        raise SystemExit(f"Image generation failed: {exc}") from exc
