import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import "bootstrap/dist/css/bootstrap.min.css";
import "./styles.css";
import "./features.css";
import "./editor.css";
import "./compare.css";

const API =
  import.meta.env.VITE_API_URL ||
  "https://manuscript-svg-be-node.onrender.com";

async function croppedSymbolPng(svg) {
  const root = new DOMParser().parseFromString(svg, "image/svg+xml").documentElement;
  if (root.localName !== "svg") throw new Error("The SVG source is invalid.");
  const box = root.viewBox.baseVal;
  const width = box.width || root.width.baseVal.value || 900;
  const height = box.height || root.height.baseVal.value || 900;
  const scale = 1600 / Math.max(width, height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  root.setAttribute("width", canvas.width);
  root.setAttribute("height", canvas.height);
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(root)], { type: "image/svg+xml" }));
  const context = canvas.getContext("2d");
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    context.drawImage(image, 0, 0);
  } finally {
    URL.revokeObjectURL(url);
  }
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
  let left = canvas.width, right = -1, top = canvas.height, bottom = -1;
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      if (pixels[(y * canvas.width + x) * 4 + 3] === 0) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = y;
    }
  }
  if (right < left) throw new Error("The symbol has no visible strokes.");
  const cropped = document.createElement("canvas");
  cropped.width = right - left + 1;
  cropped.height = bottom - top + 1;
  cropped.getContext("2d").drawImage(canvas, -left, -top);
  return new Promise((resolve, reject) => cropped.toBlob(blob =>
    blob ? resolve(blob) : reject(new Error("Could not create the symbol image.")), "image/png"));
}

function SharadaMark() {
  return (
    <svg width="1em" height="1em" viewBox="-2 -66 66 68" aria-hidden="true" focusable="false">
      <path fill="currentColor" d="M48.1 0V-21.7L20.5-1.8 16.1-8.1 34.9-21.1Q34.2-21 33.4-21H31.8Q27.7-21 24.4-22.2 21-23.3 18.2-25.3L4.7-15.6 .3-21.9 13.4-31Q11.6-33.6 10.7-36.9 9.8-40.2 9.8-43.7 9.8-46.7 10.3-49.5 10.8-52.2 11.7-55H4.4V-62.5H61.8V-55H56.6V0ZM34.4-28.3Q38.5-28.3 41.7-29 44.9-29.7 48.1-30.7V-55H20.1Q19.3-52.4 18.8-49.7 18.3-46.9 18.3-44.2 18.3-37.9 20.6-34.5 22.9-31 26.6-29.7 30.3-28.3 34.4-28.3Z" />
    </svg>
  );
}

function VectorEditor({ svg, onChange }) {
  const [zoom, setZoom] = useState(1);
  const [tool, setTool] = useState("draw");
  const [drawing, setDrawing] = useState(false);
  const geometry = React.useMemo(() => {
    const root = new DOMParser().parseFromString(svg, "image/svg+xml").documentElement;
    return {
      viewBox: root.getAttribute("viewBox") || undefined,
      preserveAspectRatio: root.getAttribute("preserveAspectRatio") || undefined,
    };
  }, [svg]);
  const [current, setCurrent] = useState([]);
  const [original] = useState(svg);

  const getPoint = (event) => {
    const svg = event.currentTarget;
    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const local = point.matrixTransform(svg.getScreenCTM().inverse());
    return `${Math.round(local.x)},${Math.round(local.y)}`;
  };
  const begin = (event) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrawing(true);
    setCurrent([getPoint(event)]);
  };
  const move = (event) => {
    if (!drawing) return;
    const next = getPoint(event);
    setCurrent((points) => [...points, next]);
  };
  const finish = () => {
    if (!current.length) {
      setDrawing(false);
      return;
    }
    const points = current.length === 1 ? [current[0], current[0]] : current;
    const added = `<path d="M ${points.join(" L ")}" fill="none" stroke="black" stroke-width="${tool === "erase" ? 16 : 7}" stroke-linecap="round" stroke-linejoin="round"/>`;
    setCurrent([]);
    setDrawing(false);
    if (tool === "draw") {
      onChange(svg.replace(/<\/svg>\s*$/, added.replace("<path ", '<path data-correction="" ') + "</svg>"));
      return;
    }
    const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
    const root = doc.documentElement;
    if (root.localName !== "svg") return;
    // Older editor versions emitted top-level pen paths with this exact style.
    const corrections = [...root.children].filter(child =>
      child.hasAttribute("data-correction") ||
      child.matches('path[fill="none"][stroke="black"][stroke-width="7"][stroke-linecap="round"]')
    );
    if (!corrections.length) return;
    let mask = root.querySelector("mask[data-eraser]");
    const layer = root.lastElementChild;
    if (!mask || !layer?.hasAttribute("data-correction") || layer.getAttribute("mask") !== `url(#${mask.id})`) {
      const id = "erase-" + crypto.randomUUID();
      const group = doc.createElementNS(root.namespaceURI, "g");
      group.setAttribute("mask", `url(#${id})`);
      group.setAttribute("data-correction", "");
      for (const child of corrections) group.append(child);
      root.append(group);
      root.insertAdjacentHTML("afterbegin", `<defs><mask id="${id}" data-eraser="" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%"><rect width="100%" height="100%" fill="white"/></mask></defs>`);
      mask = doc.getElementById(id);
    }
    mask.insertAdjacentHTML("beforeend", added);
    onChange(new XMLSerializer().serializeToString(root));
  };
  const reset = () => {
    setCurrent([]);
    setDrawing(false);
    setZoom(1);
    onChange(original);
  };

  return (
    <div className="vector-editor">
      <div className="vector-toolbar">
        <span>DRAW TO CORRECT</span>
        <div className="editor-tools">
          <button aria-pressed={tool === "draw"} onClick={() => setTool("draw")}>Draw</button>
          <button aria-pressed={tool === "erase"} onClick={() => setTool("erase")}>Eraser</button>
          <button onClick={() => setZoom((z) => Math.max(0.5, z - 0.1))}>
            −
          </button>
          <span>{Math.round(zoom * 100)}%</span>
          <button onClick={() => setZoom((z) => Math.min(2, z + 0.1))}>
            +
          </button>
          <button onClick={reset}>Reset</button>
        </div>
      </div>
      <div className="draw-canvas" style={{ transform: `scale(${zoom})` }}>
        <div
          className="rendered-svg"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
        <svg
          {...geometry}
          onPointerDown={begin}
          onPointerMove={move}
          onPointerUp={finish}
          onPointerCancel={() => { setDrawing(false); setCurrent([]); }}
        >
          {current.length > 1 && (
            <path
              d={`M ${current.join(" L ")}`}
              fill="none"
              stroke="#c36a43"
              opacity={tool === "erase" ? 0.45 : 1}
              strokeWidth={tool === "erase" ? 16 : 7}
              strokeLinecap="round"
            />
          )}
        </svg>
      </div>
      <p className="editor-hint">
        {tool === "erase" ? "Tap or drag to erase your drawn corrections." : "Draw over the symbol to add or reinforce strokes."} Reset restores the original tracing.
      </p>
      <details>
        <summary>Advanced: edit SVG source</summary>
        <textarea
          className="svg-editor"
          value={svg}
          onChange={(event) => onChange(event.target.value)}
        />
      </details>
    </div>
  );
}

function App() {
  const [file, setFile] = useState();
  const [preview, setPreview] = useState("");
  const [svg, setSvg] = useState("");
  const [fingerprint, setFingerprint] = useState("");
  const [saved, setSaved] = useState();
  const [comment, setComment] = useState("");
  const [status, setStatus] = useState("READY");
  const [error, setError] = useState("");
  async function copySymbol(asImage) {
    setError("");
    try {
      if (asImage) {
        if (!navigator.clipboard?.write || !window.ClipboardItem)
          throw new Error("This browser does not support copying images.");
        await navigator.clipboard.write([new ClipboardItem({ "image/png": croppedSymbolPng(svg) })]);
      } else {
        await navigator.clipboard.writeText(svg);
      }
      setStatus(asImage ? "IMAGE COPIED" : "SVG CODE COPIED");
    } catch (error) {
      setError("Copy failed. " + error.message);
    }
  }
  const choose = (selected) => {
    if (!selected?.type.startsWith("image/")) return;
    setFile(selected);
    setPreview(URL.createObjectURL(selected));
    setSvg("");
    setStatus("READY");
  };
  const trace = async () => {
    setStatus("TRACING");
    setError("");
    try {
      const checkBody = new FormData();
      checkBody.append("image", file);
      const check = await fetch(`${API}/api/symbols/check`, {
        method: "POST",
        body: checkBody,
      }).then((r) => r.json());
      if (check.matchFound) {
        setSvg(check.symbol.svgPath);
        setFingerprint(check.fingerprint);
        setSaved(check.symbol);
        setStatus(`MATCH ${check.matchPercentage}%`);
        return;
      }
      const processBody = new FormData();
      processBody.append("image", file);
      const result = await fetch(`${API}/api/symbols/process`, {
        method: "POST",
        body: processBody,
      }).then((r) => r.json());
      if (!result.svgPath) throw new Error(result.message || "Tracing failed");
      setSvg(result.svgPath);
      setFingerprint(result.fingerprint);
      setStatus("COMPLETE");
    } catch (e) {
      setError(e.message);
      setStatus("ERROR");
    }
  };
  const save = async () => {
    const response = await fetch(`${API}/api/symbols`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        svgPath: svg,
        fingerprint,
        correctedByUser: true,
      }),
    });
    setSaved(await response.json());
    setStatus("SAVED");
  };
  const addComment = async () => {
    if (!comment.trim() || !saved) return;
    const response = await fetch(`${API}/api/symbols/${saved._id}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: comment }),
    });
    setSaved({ ...saved, comments: await response.json() });
    setComment("");
  };
  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href="#">
          अ akshara
        </a>
        <nav>
          <a className="active" href="#digitize">
            Digitize
          </a>
          <a href="#about">About</a>
        </nav>
      </header>
      <main>
        <section className="hero" id="digitize">
          <div>
            <p className="eyebrow">MANUSCRIPT SYMBOL DIGITIZER</p>
            <h1>
              Give lost symbols
              <br />
              <em>a digital life.</em>
            </h1>
            <p className="lede">
              Turn a photograph of an unknown manuscript mark into a clean,
              editable vector. No OCR. No substitutions.
            </p>
          </div>
          <div className="orbit">
            <SharadaMark /><small>SHAPE / MEMORY / MEANING</small>
          </div>
        </section>
        <section className="workspace">
          <div className="stepper">
            <b>01 Capture</b>
            <hr />
            <b>02 Trace</b>
            <hr />
            <b>03 Export</b>
          </div>
          <div className="workspace-grid">
            <section className="panel">
              <div className="heading">
                <div>
                  <label>STEP 01 / INPUT</label>
                  <h2>Bring in a symbol</h2>
                </div>
                <strong>{status}</strong>
              </div>
              <label
                className="dropzone"
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  choose(event.dataTransfer.files[0]);
                }}
              >
                <input
                  type="file"
                  accept="image/*"
                  onChange={(event) => choose(event.target.files[0])}
                />
                <span className="upload-icon">↑</span>
                <b>Drop a manuscript photo here</b>
                <span>
                  or <u>browse from your device</u>
                </span>
                <small>PNG, JPG, WEBP · up to 10 MB</small>
              </label>
              {error && <p className="error">{error}</p>}
              <input
                id="camera-capture"
                type="file"
                accept="image/*"
                capture="environment"
                hidden
                onChange={(event) => {
                  choose(event.target.files[0]);
                  event.target.value = "";
                }}
              />
              <button
                className="outline"
                onClick={() => document.getElementById("camera-capture").click()}
              >
                ◎ Use camera
              </button>
            </section>
            <section className="panel">
              <div className="heading">
                <div>
                  <label>{svg ? "STEP 02 / EDIT" : "PREVIEW"}</label>
                  <h2>{svg ? "Refine your vector" : "Source image"}</h2>
                </div>
              </div>
              <div className={svg ? "comparison" : "preview"}>
                {preview && (
                  <div className="comparison-source">
                    <label>ORIGINAL MANUSCRIPT</label>
                    <img src={preview} alt="Original manuscript symbol" />
                  </div>
                )}
                {svg ? (
                  <div className="comparison-vector">
                    <label>GENERATED / CORRECTED VECTOR</label>
                    <VectorEditor svg={svg} onChange={setSvg} />
                  </div>
                ) : preview ? (
                  <img src={preview} alt="Manuscript symbol" />
                ) : (
                  <div>
                    <span><SharadaMark /></span>
                    <p>
                      Your source image
                      <br />
                      will appear here
                    </p>
                  </div>
                )}
              </div>
              <button
                className="primary"
                style={{ alignItems: "center" }}
                disabled={!file || status === "TRACING"}
                onClick={trace}
              >
                {status === "TRACING"
                  ? "Tracing symbol…"
                  : svg
                  ? "Re-trace symbol"
                  : "Trace this symbol"}
                <span>→</span>
              </button>
              {svg && (
                <div className="actions">
                  <button onClick={save}>Save SVG</button>
                  <button onClick={() => copySymbol(true)}>
                    Copy symbol image
                  </button>
                  <button onClick={() => copySymbol(false)}>
                    Copy SVG code
                  </button>
                  <button
                    onClick={() => {
                      const blob = new Blob([svg], { type: "image/svg+xml" });
                      const url = URL.createObjectURL(blob);
                      const link = document.createElement("a");
                      link.href = url;
                      link.download = "akshara-symbol.svg";
                      link.click();
                      URL.revokeObjectURL(url);
                    }}
                  >
                    Download SVG
                  </button>
                  <button
                    onClick={() => {
                      const image = new Image();
                      image.onload = () => {
                        const canvas = document.createElement("canvas");
                        canvas.width = 1200;
                        canvas.height = 1200;
                        const context = canvas.getContext("2d");
                        context.fillStyle = "white";
                        context.fillRect(0, 0, canvas.width, canvas.height);
                        context.drawImage(image, 0, 0, 1200, 1200);
                        const link = document.createElement("a");
                        link.download = "akshara-symbol.png";
                        link.href = canvas.toDataURL("image/png");
                        link.click();
                      };
                      image.src =
                        "data:image/svg+xml;charset=utf-8," +
                        encodeURIComponent(svg);
                    }}
                  >
                    Download PNG
                  </button>
                </div>
              )}
            </section>
          </div>
        </section>
        {saved && (
          <section className="comments">
            <h2>Previous interpretations</h2>
            {saved.comments?.length ? (
              saved.comments.map((item, index) => (
                <div className="comment" key={item._id || index}>
                  <p>{item.text}</p>
                  <small>
                    {item.createdAt &&
                      new Date(item.createdAt).toLocaleString()}
                  </small>
                </div>
              ))
            ) : (
              <p>No interpretations yet.</p>
            )}
            <h3>Add your interpretation</h3>
            <textarea
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              placeholder="Propose a meaning for this symbol…"
            />
            <button onClick={addComment}>Add comment</button>
          </section>
        )}
        <section className="principles" id="about">
          <label>WHAT THIS WEB APP DOES</label>
          <div className="principle-grid">
            <article>
              <span>01</span>
              <h3>Shape, not recognition</h3>
              <p>
                Turn manuscript symbols into digital shapes without forcing them
                into an existing character.
              </p>
            </article>
            <article>
              <span>02</span>
              <h3>Human in the loop</h3>
              <p>
                Review and correct the generated vector before saving or
                downloading it.
              </p>
            </article>
            <article>
              <span>03</span>
              <h3>Shared interpretation</h3>
              <p>
                Preserve anonymous comments so researchers can discuss possible
                meanings.
              </p>
            </article>
          </div>
        </section>
      </main>
      <footer>
        <span>AKSHARA / MANUSCRIPT SYMBOL DIGITIZER</span>
        <a
          href="https://github.com/NeXTcanCode"
          target="_blank"
          rel="noreferrer"
        >
          github.com/NeXTcanCode ↗
        </a>
      </footer>
    </div>
  );
}

createRoot(document.getElementById("root")).render(<App />);
