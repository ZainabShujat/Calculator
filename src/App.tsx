// src/App.tsx
import React, { useEffect, useRef, useState } from "react";

type HistoryItem = { id: number; expression: string; result: string; };

const isNumericChar = (v: string) => /^[0-9]$/.test(v);
const isDecimalChar = (v: string) => v === ".";
const isOperatorDisplay = (v: string) => ["+", "−", "×", "÷"].includes(v);

// Normalize for eval: convert display symbols to JS-friendly pieces
function normalizeForEvalString(s: string) {
  return s
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/−/g, "-")
    .replace(/\^/g, "**"); // support ^ as power
}

// sanitize & allow Math.* calls in expression
function sanitizeForEval(displayExpr: string, current: string) {
  let s = normalizeForEvalString(displayExpr + current).replace(/\s+/g, "");
  // remove trailing operators or dots
  while (s.length > 0 && /[+\-*/.]$/.test(s)) s = s.slice(0, -1);
  if (!s) throw new Error("Empty expression");
  return s;
}

export default function App() {
  const [expression, setExpression] = useState<string>(""); // preview / top line
  const [current, setCurrent] = useState<string>(""); // main line while typing
  const [result, setResult] = useState<string>("0");
  const [justEvaluated, setJustEvaluated] = useState<boolean>(false);

  // modes: "normal" | "scientific" | "minimal"
  const [mode, setMode] = useState<"normal" | "scientific" | "minimal">("normal");

  // history
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  // copied toast
  const [copied, setCopied] = useState(false);

  const exprRef = useRef<HTMLDivElement | null>(null);

  // load session history
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("calc_history");
      if (raw) setHistory(JSON.parse(raw));
    } catch {}
  }, []);

  // persist session history
  useEffect(() => {
    try {
      sessionStorage.setItem("calc_history", JSON.stringify(history));
    } catch {}
  }, [history]);

  // auto-scroll preview
  useEffect(() => {
    if (exprRef.current) exprRef.current.scrollLeft = exprRef.current.scrollWidth;
  }, [expression]);

  // evaluate safely (supports Math.* if inserted into expression)
  const evaluate = (disp: string, curr: string) => {
    const sanitized = sanitizeForEval(disp, curr);
    // eslint-disable-next-line no-new-func
    const value = new Function(`return (${sanitized})`)();
    if (typeof value === "number" && !Number.isNaN(value) && value !== undefined) {
      return String(value);
    }
    throw new Error("Eval failed");
  };

  const pushHistory = (expr: string, res: string) => {
    const item: HistoryItem = { id: Date.now(), expression: expr, result: res };
    setHistory((p) => [item, ...p].slice(0, 100));
  };

  // click-to-copy main display
  const copyResult = async () => {
    try {
      await navigator.clipboard.writeText(result || current || "0");
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      // ignore
    }
  };

  // helper to insert a token (for scientific functions we insert strings like "Math.sin(")
  const insertToken = (token: string) => {
    // token may be like "Math.sin(" or "(" or "^" etc.
    // when token is an operator char we reuse operator logic by calling handlePress
    // here we directly append to current or expression based on context
    if (["+", "−", "×", "÷"].includes(token)) {
      handlePress(token);
      return;
    }

    // if token is a function starting with "Math." we append to current (or if empty, start with token)
    setCurrent((p) => {
      // if just evaluated and user inserts token, start fresh
      if (justEvaluated) {
        setExpression("");
        setJustEvaluated(false);
        return token;
      }
      return p + token;
    });
  };

  // main handler (keeps old behaviour)
  const handlePress = (value: string) => {
    // Actions
    if (value === "AC") {
      setExpression("");
      setCurrent("");
      setResult("0");
      setJustEvaluated(false);
      return;
    }

    if (value === "⌫") {
      if (current.length > 0) {
        const next = current.slice(0, -1);
        setCurrent(next);
        setResult(next || "0");
      } else if (expression.length > 0) {
        setExpression((prev) => prev.slice(0, -1));
      }
      setJustEvaluated(false);
      return;
    }

    if (value === "=") {
      try {
        const fullDisplay = expression + current;
        const evaluated = evaluate(expression, current);
        if ((expression + current).trim()) pushHistory(fullDisplay, evaluated);
        setExpression(fullDisplay);
        setCurrent(evaluated);
        setResult(evaluated);
        setJustEvaluated(true);
      } catch {
        setResult("Error");
        setJustEvaluated(true);
      }
      return;
    }

    // Operator pressed
    if (isOperatorDisplay(value)) {
      if (justEvaluated) {
        setExpression(String(result) + value);
        setCurrent("");
        setJustEvaluated(false);
        return;
      }

      if (current !== "") {
        setExpression((prev) => prev + current + value);
        setCurrent("");
        return;
      }

      if (expression.length > 0) {
        const lastChar = expression.slice(-1);
        if (isOperatorDisplay(lastChar)) {
          setExpression((prev) => prev.slice(0, -1) + value);
          return;
        }
        setExpression((prev) => prev + value);
        return;
      }

      return;
    }

    // Number or dot
    if (justEvaluated) {
      if (isDecimalChar(value)) {
        setCurrent("0.");
        setResult("0.");
      } else {
        setCurrent(value);
        setResult(value);
      }
      setExpression("");
      setJustEvaluated(false);
      return;
    }

    // Prevent multiple decimals per number
    if (isDecimalChar(value)) {
      if (current.includes(".")) return;
      if (current === "") {
        setCurrent("0.");
        setResult("0.");
        return;
      }
      setCurrent((p) => {
        const next = p + ".";
        setResult(next);
        return next;
      });
      return;
    }

    // Digit
    if (isNumericChar(value)) {
      setCurrent((p) => {
        if (p === "0") return value;
        const next = p + value;
        setResult(next);
        return next;
      });
      return;
    }

    // else: fallback append (rare)
    setCurrent((p) => p + value);
  };

  // reuse history item
  const useHistoryItem = (it: HistoryItem) => {
    setExpression(it.expression);
    setCurrent(it.result);
    setResult(it.result);
    setJustEvaluated(true);
    setShowHistory(false);
  };

  const clearHistory = () => {
    setHistory([]);
    sessionStorage.removeItem("calc_history");
  };

  // Basic keypad (normal)
  const normalKeys = [
    ["AC", "⌫", "÷"],
    ["7", "8", "9", "×"],
    ["4", "5", "6", "−"],
    ["1", "2", "3", "+"],
    ["0", ".", "="],
  ];

  // extra scientific buttons (we insert JS-friendly tokens)
  const scientificButtons: { label: string; token: string }[] = [
    { label: "sin", token: "Math.sin(" },
    { label: "cos", token: "Math.cos(" },
    { label: "tan", token: "Math.tan(" },
    { label: "ln", token: "Math.log(" },
    { label: "√", token: "Math.sqrt(" },
    { label: "^", token: "^" }, // ^ will be normalized to **
    { label: "pi", token: String(Math.PI) },
  ];

  // decide ui keys to render based on mode
  const keysToRender = () => {
    if (mode === "minimal") {
      // minimal: show only digits, dot, equals and AC
      return [
        ["AC", "⌫", "÷"],
        ["7", "8", "9"],
        ["4", "5", "6"],
        ["1", "2", "3"],
        ["0", ".", "="],
      ].flat();
    }
    // normal / scientific same base layout, but scientific shows an extra row above keypad
    return normalKeys.flat();
  };

  // main display: while typing show current, otherwise show result
  const mainDisplay = current !== "" ? current : result;

  return (
    <div className="min-h-screen relative">
      {/* doodles BG is in index.css via body::before. We keep container centered */}
      <div className="min-h-screen bg-gradient-to-b from-[#ffe5ec] via-[#fff0f5] to-white flex items-center justify-center p-6">
        <div className="w-full max-w-sm sm:max-w-md bg-white/80 backdrop-blur-md rounded-2xl shadow-lg transition-shadow duration-300 overflow-hidden border border-white/40">
          {/* header: title + mode toggles + history/reset */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
            <div className="text-sm font-semibold text-gray-700">Calculator</div>

            <div className="flex items-center gap-2">
              {/* Mode toggles */}
              <div className="flex items-center rounded-full bg-white/60 p-1 border border-gray-200">
                <button
                  onClick={() => setMode("normal")}
                  className={`text-xs px-3 py-1 rounded-full ${mode === "normal" ? "bg-white text-gray-900 shadow-sm" : "text-gray-600"}`}
                >
                  Normal
                </button>
                <button
                  onClick={() => setMode("scientific")}
                  className={`text-xs px-3 py-1 rounded-full ${mode === "scientific" ? "bg-white text-gray-900 shadow-sm" : "text-gray-600"}`}
                >
                  Scientific
                </button>
                <button
                  onClick={() => setMode("minimal")}
                  className={`text-xs px-3 py-1 rounded-full ${mode === "minimal" ? "bg-white text-gray-900 shadow-sm" : "text-gray-600"}`}
                >
                  Minimal
                </button>
              </div>

              <button
                onClick={() => setShowHistory((s) => !s)}
                className="text-sm px-3 py-1 rounded-md bg-white/60 hover:bg-white/80 border border-gray-200 text-gray-700"
              >
                History
              </button>
              <button
                onClick={() => {
                  setExpression("");
                  setCurrent("");
                  setResult("0");
                  setJustEvaluated(false);
                }}
                className="text-sm px-3 py-1 rounded-md bg-white/60 hover:bg-white/80 border border-gray-200 text-gray-700"
              >
                Reset
              </button>
            </div>
          </div>

          {/* Display */}
          <div className="bg-slate-50/80 backdrop-blur-sm px-4 py-4 border-b border-gray-200 shadow-inner">
            <div ref={exprRef} className="text-right text-gray-400 text-sm mb-1 min-h-[20px] whitespace-nowrap overflow-x-auto pr-2" aria-hidden>
              {expression}
            </div>

            <div className="flex items-center justify-end gap-3">
              <div
                onClick={copyResult}
                title="Click to copy"
                className="text-right text-4xl font-semibold text-gray-900 tracking-tight cursor-pointer select-none hover:text-accent transition-colors"
              >
                {mainDisplay}
              </div>

              {/* copied toast */}
              <div className="relative">
                {copied && <div className="absolute -top-8 right-0 bg-accent text-white px-3 py-1 rounded-md text-xs animate-pop">Copied!</div>}
              </div>
            </div>
          </div>

          {/* Optional scientific row */}
          {mode === "scientific" && (
            <div className="px-4 py-3 border-b bg-white/50">
              <div className="flex gap-2 flex-wrap">
                {scientificButtons.map((b) => (
                  <button
                    key={b.label}
                    onClick={() => {
                      // for ^ we append caret; sanitize later to **
                      if (b.label === "^") insertToken("^");
                      else insertToken(b.token);
                    }}
                    className="text-sm px-3 py-2 rounded-md bg-white/80 border border-gray-200 hover:bg-gray-50 text-gray-700"
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Keypad */}
          <div className="grid grid-cols-4 gap-3 p-4 bg-gradient-to-b from-white to-[#fff0f5]">
            {keysToRender().map((key) => {
              const isOp = isOperatorDisplay(String(key));
              const isAction = ["AC", "⌫"].includes(String(key));
              const isEq = key === "=";
              const spanClass = isAction ? "col-span-2" : isEq ? "col-span-2" : "";
              const baseClass = isOp
                ? "bg-pink-100 hover:bg-pink-200 text-accent"
                : isAction
                ? "bg-gray-100 hover:bg-gray-200 text-gray-700"
                : isEq
                ? "bg-accent hover:bg-[#E63959] text-white"
                : "bg-white hover:bg-pink-50 text-gray-900";

              return (
                <button
                  key={String(key)}
                  onClick={() => handlePress(String(key))}
                  className={`${baseClass} ${spanClass} py-4 rounded-lg font-semibold transition shadow-sm`}
                >
                  {String(key)}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* History drawer */}
      {showHistory && (
        <div className="fixed inset-0 flex items-start justify-end p-6 pointer-events-none" aria-hidden={!showHistory}>
          <div className="w-full max-w-sm pointer-events-auto bg-white/95 rounded-2xl shadow-2xl border border-gray-200 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b">
              <div className="font-semibold text-gray-800">Session History</div>
              <div className="flex items-center gap-2">
                <button onClick={clearHistory} className="text-sm px-3 py-1 rounded-md bg-white/60 hover:bg-white/80 border border-gray-200 text-gray-700">Clear</button>
                <button onClick={() => setShowHistory(false)} className="text-sm px-3 py-1 rounded-md bg-white/60 hover:bg-white/80 border border-gray-200 text-gray-700">Close</button>
              </div>
            </div>

            <div className="max-h-[60vh] overflow-auto p-3">
              {history.length === 0 ? (
                <div className="p-4 text-sm text-gray-500">No history yet. Calculations will appear here.</div>
              ) : (
                <ul className="space-y-2">
                  {history.map((it) => (
                    <li key={it.id} className="p-3 rounded-lg bg-gray-50 hover:bg-gray-100 cursor-pointer border" onClick={() => useHistoryItem(it)}>
                      <div className="text-sm text-gray-600 truncate">{it.expression}</div>
                      <div className="text-lg font-medium text-gray-900">{it.result}</div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
