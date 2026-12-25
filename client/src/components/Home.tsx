import { useState } from "react";
import { savedName } from "../state/useGame";

const Stopwatch = () => (
  <svg className="stopwatch" viewBox="0 0 120 120" width="120" height="120" aria-hidden="true">
    <defs>
      <linearGradient id="sg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#2f8cff" />
        <stop offset="1" stopColor="#19d3a2" />
      </linearGradient>
    </defs>
    <rect x="50" y="3" width="20" height="10" rx="3" fill="url(#sg)" />
    <rect x="56" y="11" width="8" height="11" fill="url(#sg)" />
    <circle cx="60" cy="68" r="46" fill="#0a2036" stroke="url(#sg)" strokeWidth="6" />
    {Array.from({ length: 12 }, (_, i) => (
      <line
        key={i}
        x1="60"
        y1="28"
        x2="60"
        y2={i % 3 ? 32 : 36}
        transform={`rotate(${i * 30} 60 68)`}
        stroke={i % 3 ? "#5b7a96" : "#bfe3ff"}
        strokeWidth={i % 3 ? 2 : 3}
        strokeLinecap="round"
      />
    ))}
    <line className="hand" x1="60" y1="68" x2="60" y2="36" stroke="#5dffc0" strokeWidth="4" strokeLinecap="round" />
    <circle cx="60" cy="68" r="5.5" fill="#fff" />
  </svg>
);

interface Props {
  prefillCode: string;
  onCreate: (name: string) => void;
  onJoin: (code: string, name: string) => void;
  onError: (text: string) => void;
}

export function Home({ prefillCode, onCreate, onJoin, onError }: Props) {
  const [name, setName] = useState(savedName);
  const [code, setCode] = useState(prefillCode);

  const join = () => {
    if (!name.trim()) return onError("Escribe tu nombre primero 🙂");
    if (code.length !== 4) return onError("El código tiene 4 letras");
    onJoin(code, name.trim());
  };
  const create = () => {
    if (!name.trim()) return onError("Escribe tu nombre primero 🙂");
    onCreate(name.trim());
  };

  return (
    <section className="screen">
      <div className="logo">
        <Stopwatch />
        <h1>Para el Cronómetro</h1>
        <p className="sub">Cuenta los segundos en tu cabeza… sin mirar el reloj.</p>
      </div>
      <form
        className="card stack"
        onSubmit={(e) => {
          e.preventDefault();
          code ? join() : create();
        }}
      >
        <input type="text" placeholder="Tu nombre" maxLength={14} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
        {!prefillCode && (
          <>
            <button type="button" className="btn" onClick={create}>
              Crear sala
            </button>
            <div className="divider">— o entra a una —</div>
          </>
        )}
        <input
          type="text"
          className="code"
          placeholder="CÓDIGO"
          maxLength={4}
          autoComplete="off"
          autoCapitalize="characters"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ""))}
        />
        <button type="button" className={`btn ${prefillCode ? "" : "ghost"}`} onClick={join}>
          Entrar a la sala
        </button>
      </form>
    </section>
  );
}
