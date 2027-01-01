// @ts-nocheck
/**
 * BEATCAVE BOOKING — Portal Clienti
 * File: App.tsx
 */

import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { initializeApp } from "firebase/app";
import { getMessaging, getToken, onMessage } from "firebase/messaging";
import {
  registrati, accedi, esci,
  fetchDisponibilita, inviaRichiesta,
  fetchRichiesteCliente, fetchSessioniCliente,
  fetchProfilo, aggiornaProfilo, resetPassword, aggiornaPassword,
} from "./supabase";

// ── Firebase ──
const firebaseApp = initializeApp({
  apiKey:            import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain:        `${import.meta.env.VITE_FIREBASE_PROJECT_ID}.firebaseapp.com`,
  projectId:         import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket:     `${import.meta.env.VITE_FIREBASE_PROJECT_ID}.firebasestorage.app`,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId:             import.meta.env.VITE_FIREBASE_APP_ID,
});

const SUPA_BASE = "https://lpznonwpofwywtvikgfm.supabase.co/rest/v1";
const SUPA_KEY  = "sb_publishable_BGd9aD4jqt6K6txVpDCifA_C-IvCaP_";
const SUPA_H    = { "apikey": SUPA_KEY, "Authorization": `Bearer ${SUPA_KEY}`, "Content-Type": "application/json", "Prefer": "return=representation" };

async function richiediNotifiche(userId) {
  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") return null;
    const messaging = getMessaging(firebaseApp);
    const token = await getToken(messaging, { vapidKey: import.meta.env.VITE_FIREBASE_VAPID_KEY });
    if (!token) return null;
    await fetch(`${SUPA_BASE}/fcm_tokens`, {
      method: "POST",
      headers: { ...SUPA_H },
      body: JSON.stringify({ user_id: userId, token, tipo: "cliente" }),
    });
    return token;
  } catch { return null; }
}

const C = {
  orange:      "#E3C29C",
  orangeLight: "rgba(227,194,156,0.14)",
  dark:        "#0D0B0A",
  green:       "#A8D0AE",
  greenLight:  "rgba(168,208,174,0.16)",
  greenDark:   "#A8D0AE",
  amber:       "#E3C29C",
  amberLight:  "rgba(227,194,156,0.14)",
  amberDark:   "#E3C29C",
  purple:      "#E3C29C",
  purpleLight: "rgba(227,194,156,0.14)",
  border:      "rgba(255,255,255,0.1)",
  bg:          "#0D0B0A",
  grad:        "linear-gradient(135deg,#E3C29C,#B58763)",
  onAccent:    "#1A140F",
  t1:          "#F3EEE7",
  t2:          "rgba(243,238,231,0.6)",
} as const;

const VETRO       = "linear-gradient(180deg,rgba(255,255,255,0.1),rgba(255,255,255,0.035))";
const SOMBRA_CARD = "0 1px 0 rgba(255,255,255,0.12) inset, 0 12px 32px rgba(0,0,0,0.45), 0 2px 6px rgba(0,0,0,0.35)";
const SOMBRA_BTN  = "inset 0 1px 0 rgba(255,255,255,0.35), inset 0 -2px 6px rgba(120,80,50,0.25), 0 8px 20px rgba(181,135,99,0.32), 0 2px 4px rgba(0,0,0,0.4)";
const SOMBRA_HERO = "0 22px 48px rgba(0,0,0,0.55), 0 0 46px rgba(227,194,156,0.14), inset 0 1px 0 rgba(255,255,255,0.2)";
const SOMBRA_BAR  = "0 20px 44px rgba(0,0,0,0.65), 0 3px 10px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.12)";

const MESI       = ["Gennaio","Febbraio","Marzo","Aprile","Maggio","Giugno","Luglio","Agosto","Settembre","Ottobre","Novembre","Dicembre"];
const MESI_BREVI = ["Gen","Feb","Mar","Apr","Mag","Giu","Lug","Ago","Set","Ott","Nov","Dic"];
const GIORNI_BREVI = ["L","M","M","G","V","S","D"];

const PUBLIC_URL = "https://audio.beatcavestudio.it";

async function supaReq(path, options) {
  const res = await fetch(`${SUPA_BASE}${path}`, { ...options, headers: { ...SUPA_H, ...(options?.headers ?? {}) } });
  if (!res.ok) throw new Error(await res.text());
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

function normPacchetto(r) {
  return {
    id: r.id,
    nome: r.nome ?? "Pacchetto",
    num: Number(r.num_sessioni ?? r.numSessioni ?? 0),
    pagato: !!r.pagato,
  };
}
async function fetchPacchettiCliente(email) {
  const rows = await supaReq(`/pacchetti?cliente_email=eq.${encodeURIComponent(email)}`);
  return (rows ?? []).map(normPacchetto).sort((a, b) => b.id - a.id);
}
function statoPacchetto(p, sessioni) {
  const oggi = oggiISO();
  const collegate = sessioni
    .filter(s => s.pacchetto_id === p.id)
    .sort((a, b) => (a.data + a.ora_inizio).localeCompare(b.data + b.ora_inizio));
  const fatte = collegate.filter(s => s.data < oggi).length;
  const resto = Math.max(0, p.num - collegate.length);
  return { collegate, fatte, resto, completo: p.num > 0 && fatte >= p.num };
}

type Tab = "prenota" | "sessioni" | "brani" | "profilo";

function giornoSettimana(d) { return (d.getDay() + 6) % 7; }

function generaGriglia(anno, mese) {
  const primo  = new Date(anno, mese, 1);
  const ultimo = new Date(anno, mese + 1, 0);
  const offset = giornoSettimana(primo);
  const prec   = new Date(anno, mese, 0);
  const celle = [];
  for (let i = offset - 1; i >= 0; i--) {
    const g = prec.getDate() - i;
    const m = mese === 0 ? 11 : mese - 1;
    const a = mese === 0 ? anno - 1 : anno;
    celle.push({ giorno: g, corrente: false, iso: `${a}-${String(m+1).padStart(2,"0")}-${String(g).padStart(2,"0")}` });
  }
  for (let g = 1; g <= ultimo.getDate(); g++) {
    celle.push({ giorno: g, corrente: true, iso: `${anno}-${String(mese+1).padStart(2,"0")}-${String(g).padStart(2,"0")}` });
  }
  let ex = 1;
  while (celle.length % 7 !== 0) {
    const ms = mese === 11 ? 0 : mese + 1;
    const as = mese === 11 ? anno + 1 : anno;
    celle.push({ giorno: ex++, corrente: false, iso: `${as}-${String(ms+1).padStart(2,"0")}-${String(ex-1).padStart(2,"0")}` });
  }
  return celle;
}

function formatDataLeggibile(iso) {
  if (!iso) return "";
  const d = new Date(iso + "T12:00:00");
  return `${d.getDate()} ${MESI_BREVI[d.getMonth()]} ${d.getFullYear()}`;
}

function oggiISO() { return new Date().toISOString().split("T")[0]; }

function badgeSessione(stato) {
  switch (stato) {
    case "confermata":    return { label: "Confermata",    bg: C.greenLight,  color: C.greenDark };
    case "in_corso":      return { label: "In corso",      bg: C.orangeLight, color: C.orange    };
    case "da_confermare": return { label: "Da confermare", bg: C.amberLight,  color: C.amberDark };
    default:              return { label: stato,           bg: "rgba(255,255,255,0.08)",     color: C.t2      };
  }
}

const TIPO_COLORI = {
  Registrazione: "#E3C29C",
  Mixing:        "#A8D0AE",
  Produzione:    "#D9A394",
  Mastering:     "#9FB3C8",
};

const noAcc = (s) => typeof s === "string" ? s.normalize("NFD").replace(/[\u0300-\u036f]/g, "") : s;

function SectionLabel({ children }) {
  return <div className="ph" style={{ fontSize: 10, color: C.t2, letterSpacing: "1.4px", marginBottom: 8 }}>{Array.isArray(children) ? children.map((c, i) => <span key={i}>{noAcc(c)}</span>) : noAcc(children)}</div>;
}

function Card({ children, style }) {
  return <div style={{ background: VETRO, border: `1px solid ${C.border}`, boxShadow: SOMBRA_CARD, borderRadius: 20, padding: 16, backdropFilter: "blur(20px)", WebkitBackdropFilter: "blur(20px)", ...style }}>{children}</div>;
}

function LoadingScreen() {
  return (
    <div style={{ width: "100%", minHeight: "100dvh", background: C.dark, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", fontFamily: "'SF Pro Text','Helvetica Neue',Arial,sans-serif" }}>
      <img src="/logo.png" alt="Beatcave Studio" style={{ height: 36, width: "auto", filter: "brightness(0) invert(1)", display: "block", marginBottom: 24 }} />
      <div style={{ display: "flex", gap: 6 }}>
        {[0,1,2].map(i => <div key={i} style={{ width: 8, height: 8, borderRadius: "50%", background: C.grad, opacity: 0.3 + i * 0.3 }} />)}
      </div>
    </div>
  );
}

function AudioPlayer({ url, nome }) {
  const audioRef = useRef(null);
  const [playing, setPlaying]   = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);

  const toggle = () => {
    if (!audioRef.current) return;
    if (playing) { audioRef.current.pause(); setPlaying(false); }
    else { audioRef.current.play(); setPlaying(true); }
  };

  const formatTime = (s) => `${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,"0")}`;

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, background: C.orangeLight, borderRadius: 10, padding: "10px 12px" }}>
      <audio ref={audioRef} src={url}
        onTimeUpdate={e => setProgress((e.currentTarget.currentTime / (e.currentTarget.duration || 1)) * 100)}
        onLoadedMetadata={e => setDuration(e.currentTarget.duration)}
        onEnded={() => setPlaying(false)} />
      <button onClick={toggle} style={{ width: 36, height: 36, borderRadius: "50%", background: C.orange, border: "none", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}>
        {playing
          ? <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><rect x="2" y="1" width="3" height="10" rx="1" fill="#1A140F"/><rect x="7" y="1" width="3" height="10" rx="1" fill="#1A140F"/></svg>
          : <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M3 1l8 5-8 5V1z" fill="#1A140F"/></svg>
        }
      </button>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: C.orange, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", marginBottom: 4 }}>{nome}</div>
        <div style={{ height: 4, background: "rgba(227,194,156,0.2)", borderRadius: 2, overflow: "hidden", cursor: "pointer" }}
          onClick={e => {
            if (!audioRef.current) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const x = (e.clientX - rect.left) / rect.width;
            audioRef.current.currentTime = x * audioRef.current.duration;
          }}>
          <div style={{ height: "100%", width: `${progress}%`, background: C.orange, borderRadius: 2, transition: "width 0.1s" }} />
        </div>
      </div>
      <div style={{ fontSize: 10, color: C.orange, flexShrink: 0 }}>{formatTime(duration)}</div>
    </div>
  );
}

function TabBrani({ utente }) {
  const [files, setFiles]     = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supaReq(`/audio_files?cliente_email=eq.${encodeURIComponent(utente.email)}&order=brano,creato_il`)
      .then(rows => { setFiles(rows ?? []); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  const perBrano = files.reduce((acc, f) => {
    if (!acc[f.brano]) acc[f.brano] = [];
    acc[f.brano].push(f);
    return acc;
  }, {});

  const brani = Object.keys(perBrano).sort();

  if (loading) return <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, color: "rgba(243,238,231,0.5)" }}>Caricamento…</div>;

  return (
    <div style={{ flex: 1, overflowY: "auto", padding: "14px 16px", paddingBottom: 130, display: "flex", flexDirection: "column", gap: 12 }}>
      {brani.length === 0 ? (
        <div style={{ textAlign: "center", padding: "48px 0" }}>
          <div style={{ fontSize: 40, marginBottom: 16 }}>🎵</div>
          <div style={{ fontSize: 14, fontWeight: 600, color: "rgba(243,238,231,0.75)", marginBottom: 6 }}>Nessun file ancora</div>
          <div style={{ fontSize: 12, color: "rgba(243,238,231,0.5)", lineHeight: 1.6 }}>Lo studio caricherà qui i tuoi brani<br/>dopo le sessioni</div>
        </div>
      ) : (
        <>
          <div style={{ fontSize: 12, color: C.t2, marginBottom: 4 }}>
            {files.length} file · {brani.length} {brani.length === 1 ? "brano" : "brani"}
          </div>
          {brani.map(brano => (
            <div key={brano} style={{ background: "rgba(255,255,255,0.06)", border: `0.5px solid ${C.border}`, borderRadius: 12, padding: 14 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                <span style={{ fontSize: 16 }}>🎵</span>
                <span style={{ fontSize: 14, fontWeight: 700, color: C.t1 }}>{brano}</span>
                <span style={{ fontSize: 10, color: "rgba(243,238,231,0.5)", background: "rgba(255,255,255,0.08)", padding: "2px 8px", borderRadius: 8 }}>{perBrano[brano].length} file</span>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {perBrano[brano].map(f => (
                  <div key={f.id} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    <AudioPlayer url={`${PUBLIC_URL}/${f.storage_path}`} nome={f.nome_file} />
                    <a href={`${PUBLIC_URL}/${f.storage_path}`} download={f.nome_file}
                      style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, fontSize: 12, fontWeight: 600, color: C.orange, background: C.orangeLight, padding: "8px", borderRadius: 8, textDecoration: "none" }}>
                      ⬇ Scarica
                    </a>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

function SchermatAuth({ onLogin }) {
  const [modo, setModo]         = useState("login");
  const [email, setEmail]       = useState("");
  const [password, setPassword] = useState("");
  const [nome, setNome]         = useState("");
  const [telefono, setTelefono] = useState("");
  const [errore, setErrore]     = useState("");
  const [loading, setLoading]   = useState(false);
  const [resetInviato, setResetInviato] = useState(false);

  const handleReset = async () => {
    if (!email.trim()) { setErrore("Inserisci la tua email prima"); return; }
    setLoading(true);
    try {
      await resetPassword(email);
      setResetInviato(true);
    } catch { setErrore("Errore nell'invio. Controlla l'email."); }
    finally { setLoading(false); }
  };

  const handleSubmit = async () => {
    setErrore("");
    setLoading(true);
    try {
      if (modo === "registrati") {
        if (!nome.trim()) { setErrore("Inserisci il tuo nome"); setLoading(false); return; }
        if (!telefono.trim()) { setErrore("Inserisci il tuo numero di telefono"); setLoading(false); return; }
        const regData = await registrati(email, password, nome.trim(), telefono.trim());
        if (regData?.access_token && regData?.user?.id) {
          onLogin({ id: regData.user.id, email: regData.user.email, token: regData.access_token });
          return;
        }
      }
      const data = await accedi(email, password);
      if (!data?.user?.id) throw new Error("Login fallito");
      onLogin({ id: data.user.id, email: data.user.email, token: data.access_token });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Errore sconosciuto";
      if (msg.includes("Invalid")) setErrore("Email o password errati");
      else if (msg.includes("already")) setErrore("Email già registrata");
      else if (msg.includes("not confirmed")) setErrore("Controlla la tua email per confermare l'account");
      else setErrore(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: 430, margin: "0 auto", minHeight: "100dvh", background: C.bg, display: "flex", flexDirection: "column", fontFamily: "'SF Pro Text','Helvetica Neue',Arial,sans-serif", WebkitFontSmoothing: "antialiased" }}>
      <div style={{ background: C.dark, paddingTop: "calc(env(safe-area-inset-top, 0px) + 24px)", paddingBottom: 28, paddingLeft: 20, paddingRight: 20, display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
        <img src="/logo.png" alt="Beatcave Studio" style={{ height: 32, width: "auto", filter: "brightness(0) invert(1)", display: "block" }} />
        <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)", marginTop: 2 }}>Portale clienti</div>
      </div>
      <div style={{ flex: 1, padding: 20, display: "flex", flexDirection: "column", gap: 16 }}>
        <div style={{ display: "flex", borderRadius: 10, border: `0.5px solid ${C.border}`, overflow: "hidden", background: "rgba(255,255,255,0.06)" }}>
          <button onClick={() => setModo("login")} style={{ flex: 1, padding: "11px", fontSize: 13, fontWeight: modo === "login" ? 700 : 500, border: "none", cursor: "pointer", background: modo === "login" ? C.grad : "transparent", color: modo === "login" ? C.onAccent : C.t2 }}>Accedi</button>
          <button onClick={() => setModo("registrati")} style={{ flex: 1, padding: "11px", fontSize: 13, fontWeight: modo === "registrati" ? 700 : 500, border: "none", borderLeft: `0.5px solid ${C.border}`, cursor: "pointer", background: modo === "registrati" ? C.grad : "transparent", color: modo === "registrati" ? C.onAccent : C.t2 }}>Registrati</button>
        </div>
        <Card>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {modo === "registrati" && (
              <>
                <div>
                  <SectionLabel>Nome completo</SectionLabel>
                  <input type="text" placeholder="Mario Bianchi" value={nome} onChange={e => setNome(e.target.value)}
                    style={{ width: "100%", padding: "11px 13px", borderRadius: 10, border: `0.5px solid ${C.border}`, fontSize: 14, boxSizing: "border-box", outline: "none" }} />
                </div>
                <div>
                  <SectionLabel>Telefono</SectionLabel>
                  <input type="tel" placeholder="+39 333 123 4567" value={telefono} onChange={e => setTelefono(e.target.value)}
                    style={{ width: "100%", padding: "11px 13px", borderRadius: 10, border: `0.5px solid ${C.border}`, fontSize: 14, boxSizing: "border-box", outline: "none" }} />
                </div>
              </>
            )}
            <div>
              <SectionLabel>Email</SectionLabel>
              <input type="email" placeholder="mario@email.com" value={email} onChange={e => setEmail(e.target.value)}
                style={{ width: "100%", padding: "11px 13px", borderRadius: 10, border: `0.5px solid ${C.border}`, fontSize: 14, boxSizing: "border-box", outline: "none" }} />
            </div>
            <div>
              <SectionLabel>Password</SectionLabel>
              <input type="password" placeholder="••••••••" value={password} onChange={e => setPassword(e.target.value)}
                onKeyDown={e => e.key === "Enter" && handleSubmit()}
                style={{ width: "100%", padding: "11px 13px", borderRadius: 10, border: `0.5px solid ${C.border}`, fontSize: 14, boxSizing: "border-box", outline: "none" }} />
            </div>
            {errore && <div style={{ fontSize: 12, color: "#EBA194", background: "rgba(214,106,90,0.14)", padding: "8px 12px", borderRadius: 8 }}>{errore}</div>}
            <button onClick={handleSubmit} disabled={loading}
              style={{ width: "100%", padding: "13px", borderRadius: 12, border: "none", background: loading ? "rgba(255,255,255,0.12)" : C.grad, boxShadow: SOMBRA_BTN, color: C.onAccent, fontSize: 15, fontWeight: 700, cursor: loading ? "default" : "pointer" }}>
              {loading ? "Caricamento…" : modo === "login" ? "Accedi" : "Crea account"}
            </button>
            {modo === "login" && (
              <div style={{ textAlign: "center" }}>
                {resetInviato ? (
                  <div style={{ fontSize: 12, color: C.green, fontWeight: 600 }}>✓ Email inviata! Controlla la tua casella.</div>
                ) : (
                  <button onClick={handleReset} style={{ fontSize: 12, color: C.orange, background: "none", border: "none", cursor: "pointer", textDecoration: "underline" }}>
                    Password dimenticata?
                  </button>
                )}
              </div>
            )}
          </div>
        </Card>
        <div style={{ background: C.orangeLight, borderRadius: 10, padding: "10px 13px", fontSize: 12, color: C.orange, lineHeight: 1.5 }}>
          <strong>Beatcave Studio</strong> — Prenota le tue sessioni e tieni traccia di tutto in un unico posto.
        </div>
      </div>
    </div>
  );
}

function TabPrenota({ utente, profilo, giornoIniziale }) {
  const now = new Date();
  const base = giornoIniziale ? new Date(giornoIniziale + "T12:00:00") : now;
  const [anno, setAnno] = useState(base.getFullYear());
  const [mese, setMese] = useState(base.getMonth());
  const [giornoSel, setGiornoSel] = useState(giornoIniziale ?? oggiISO());
  const [disponibilita, setDisp]  = useState([]);
  const [loading, setLoading]     = useState(true);
  const [slotSel, setSlotSel]     = useState(null);
  const [tipo, setTipo]           = useState("Registrazione");
  const [note, setNote]           = useState("");
  const [inviando, setInviando]   = useState(false);
  const [successo, setSuccesso]   = useState(false);

  useEffect(() => {
    fetchDisponibilita().then(rows => { setDisp(rows); setLoading(false); }).catch(() => setLoading(false));
  }, []);

  const prev = () => { if (mese === 0) { setAnno(a => a - 1); setMese(11); } else setMese(m => m - 1); };
  const next = () => { if (mese === 11) { setAnno(a => a + 1); setMese(0); } else setMese(m => m + 1); };

  const celle = generaGriglia(anno, mese);
  const giorniConSlot = new Set(disponibilita.map(d => d.data));
  const slotGiorno = disponibilita.filter(d => d.data === giornoSel);
  const oggiStr = oggiISO();

  const handleInvia = async () => {
    if (!slotSel) return;
    setInviando(true);
    try {
      await inviaRichiesta({
        cliente_id: utente.id, cliente_nome: profilo?.nome ?? utente.email,
        cliente_email: utente.email, disponibilita_id: slotSel.id,
        data: slotSel.data, ora_inizio: slotSel.ora_inizio, ora_fine: slotSel.ora_fine,
        tipo, note,
      });
      setSuccesso(true);
      setSlotSel(null);
      setNote("");
      setTimeout(() => setSuccesso(false), 3000);
      fetchDisponibilita().then(rows => setDisp(rows));
    } catch { alert("Errore nell'invio della richiesta. Riprova."); }
    finally { setInviando(false); }
  };

  return (
    <div style={{ flex: 1, overflowY: "auto", padding: "14px 16px", paddingBottom: 130, display: "flex", flexDirection: "column", gap: 12 }}>
      {successo && <div style={{ background: C.green, color: C.onAccent, borderRadius: 10, padding: "12px 14px", fontSize: 13, fontWeight: 700, textAlign: "center" }}>✓ Richiesta inviata! Ti confermeremo presto.</div>}
      <Card>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
          <div style={{ fontSize: 14, fontWeight: 600 }}>{MESI[mese]} {anno}</div>
          <div style={{ display: "flex", gap: 4 }}>
            <button onClick={prev} style={{ width: 28, height: 28, borderRadius: 7, border: `0.5px solid ${C.border}`, background: "rgba(255,255,255,0.08)", fontSize: 13, cursor: "pointer", color: "rgba(243,238,231,0.75)" }}>‹</button>
            <button onClick={() => { setAnno(now.getFullYear()); setMese(now.getMonth()); setGiornoSel(oggiISO()); }} style={{ height: 28, padding: "0 10px", borderRadius: 7, border: `0.5px solid ${C.border}`, background: "rgba(255,255,255,0.08)", fontSize: 11, fontWeight: 600, cursor: "pointer", color: C.orange }}>Oggi</button>
            <button onClick={next} style={{ width: 28, height: 28, borderRadius: 7, border: `0.5px solid ${C.border}`, background: "rgba(255,255,255,0.08)", fontSize: 13, cursor: "pointer", color: "rgba(243,238,231,0.75)" }}>›</button>
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", marginBottom: 4 }}>
          {GIORNI_BREVI.map((g, i) => <div key={i} style={{ textAlign: "center", fontSize: 10, color: "rgba(243,238,231,0.5)", padding: "2px 0" }}>{g}</div>)}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 3 }}>
          {celle.map((cella, i) => {
            const isOggi  = cella.iso === oggiStr;
            const isSel   = cella.iso === giornoSel;
            const hasSlot = giorniConSlot.has(cella.iso);
            let bg = "transparent", color = cella.corrente ? C.t1 : "rgba(243,238,231,0.28)", fontWeight = 400, border = "none";
            if (isOggi) { bg = C.grad; color = C.onAccent; fontWeight = 700; }
            else if (isSel && cella.corrente) { bg = C.orangeLight; color = C.orange; fontWeight = 700; border = `1.5px solid ${C.orange}`; }
            return (
              <div key={i} onClick={() => cella.corrente && setGiornoSel(cella.iso)}
                style={{ aspectRatio: "1", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", fontSize: 12, borderRadius: 8, position: "relative", cursor: cella.corrente ? "pointer" : "default", background: bg, color, fontWeight, border }}>
                {cella.giorno}
                {hasSlot && <div style={{ position: "absolute", bottom: 2, left: "50%", transform: "translateX(-50%)", width: 4, height: 4, borderRadius: "50%", background: isOggi ? "rgba(255,255,255,0.8)" : C.orange }} />}
              </div>
            );
          })}
        </div>
      </Card>
      <Card>
        <SectionLabel>Slot disponibili — {formatDataLeggibile(giornoSel)}</SectionLabel>
        {loading ? (
          <div style={{ fontSize: 13, color: "rgba(243,238,231,0.5)", textAlign: "center", padding: "12px 0" }}>Caricamento…</div>
        ) : slotGiorno.length === 0 ? (
          <div style={{ fontSize: 13, color: "rgba(243,238,231,0.5)", textAlign: "center", padding: "12px 0" }}>Nessuno slot disponibile in questa data</div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {slotGiorno.map(slot => {
              const sel = slotSel?.id === slot.id;
              return (
                <button key={slot.id} onClick={() => setSlotSel(sel ? null : slot)}
                  style={{ padding: "11px 8px", borderRadius: 10, border: `${sel ? "1.5px" : "0.5px"} solid ${sel ? C.orange : C.border}`, background: sel ? C.orangeLight : "rgba(255,255,255,0.06)", fontSize: 13, fontWeight: sel ? 700 : 500, color: sel ? C.orange : "rgba(243,238,231,0.75)", cursor: "pointer" }}>
                  {slot.ora_inizio} – {slot.ora_fine}
                </button>
              );
            })}
          </div>
        )}
      </Card>
      {slotSel && (
        <Card>
          <SectionLabel>Dettagli richiesta</SectionLabel>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div>
              <SectionLabel>Tipo sessione</SectionLabel>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                {["Registrazione","Mixing","Produzione","Mastering"].map(t => (
                  <button key={t} onClick={() => setTipo(t)}
                    style={{ padding: "9px 8px", borderRadius: 9, border: `${tipo === t ? "1.5px" : "0.5px"} solid ${tipo === t ? TIPO_COLORI[t] : C.border}`, background: tipo === t ? `${TIPO_COLORI[t]}18` : "rgba(255,255,255,0.06)", fontSize: 12, fontWeight: tipo === t ? 700 : 500, color: tipo === t ? TIPO_COLORI[t] : "rgba(243,238,231,0.75)", cursor: "pointer" }}>
                    {t}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <SectionLabel>Note (opzionale)</SectionLabel>
              <textarea placeholder="Aggiungi una nota per lo studio…" value={note} onChange={e => setNote(e.target.value)} rows={3}
                style={{ width: "100%", padding: "11px 13px", borderRadius: 10, border: `0.5px solid ${C.border}`, fontSize: 13, resize: "none", outline: "none", boxSizing: "border-box", fontFamily: "inherit" }} />
            </div>
            <div style={{ background: C.orangeLight, borderRadius: 9, padding: "10px 12px", fontSize: 12, color: C.orange, lineHeight: 1.5 }}>
              Stai richiedendo: <strong>{slotSel.ora_inizio} – {slotSel.ora_fine}</strong> il <strong>{formatDataLeggibile(slotSel.data)}</strong>
            </div>
            <button onClick={handleInvia} disabled={inviando}
              style={{ width: "100%", padding: "13px", borderRadius: 12, border: "none", background: inviando ? "rgba(255,255,255,0.12)" : C.grad, boxShadow: SOMBRA_BTN, color: C.onAccent, fontSize: 15, fontWeight: 700, cursor: inviando ? "default" : "pointer" }}>
              {inviando ? "Invio in corso…" : "Invia richiesta"}
            </button>
          </div>
        </Card>
      )}
    </div>
  );
}

function TabSessioni({ utente }) {
  const [richieste, setRichieste] = useState([]);
  const [sessioni, setSessioni]   = useState([]);
  const [loading, setLoading]     = useState(true);

  useEffect(() => {
    Promise.all([
      fetchRichiesteCliente(utente.id),
      fetchSessioniCliente(utente.email),
    ]).then(([r, s]) => { setRichieste(r); setSessioni(s); setLoading(false); })
    .catch(() => setLoading(false));
  }, []);

  const oggi = oggiISO();
  const sessioniFuture  = sessioni.filter(s => s.data >= oggi);
  const sessioniPassate = sessioni.filter(s => s.data < oggi);
  const richiesteInAttesa = richieste.filter(r => r.stato === "in_attesa");

  if (loading) return <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, color: "rgba(243,238,231,0.5)" }}>Caricamento…</div>;

  return (
    <div style={{ flex: 1, overflowY: "auto", padding: "14px 16px", paddingBottom: 130, display: "flex", flexDirection: "column", gap: 12 }}>
      {richiesteInAttesa.length > 0 && (
        <Card>
          <SectionLabel>In attesa di conferma</SectionLabel>
          {richiesteInAttesa.map((r, i) => (
            <div key={r.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderBottom: i < richiesteInAttesa.length - 1 ? `0.5px solid rgba(255,255,255,0.08)` : "none" }}>
              <div style={{ width: 8, height: 8, borderRadius: "50%", background: C.amber, flexShrink: 0 }} />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{r.tipo}</div>
                <div style={{ fontSize: 11, color: C.t2, marginTop: 1 }}>{formatDataLeggibile(r.data)} · {r.ora_inizio}–{r.ora_fine}</div>
              </div>
              <div style={{ fontSize: 10, fontWeight: 600, padding: "2px 8px", borderRadius: 10, background: C.amberLight, color: C.amberDark }}>In attesa</div>
            </div>
          ))}
        </Card>
      )}
      {sessioniFuture.length > 0 && (
        <Card>
          <SectionLabel>Prossime sessioni</SectionLabel>
          {sessioniFuture.map((s, i) => {
            const badge = badgeSessione(s.stato);
            return (
              <div key={s.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderBottom: i < sessioniFuture.length - 1 ? `0.5px solid rgba(255,255,255,0.08)` : "none" }}>
                <div style={{ width: 8, height: 8, borderRadius: "50%", background: TIPO_COLORI[s.tipo] ?? C.orange, flexShrink: 0 }} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{s.tipo}</div>
                  <div style={{ fontSize: 11, color: C.t2, marginTop: 1 }}>{formatDataLeggibile(s.data)} · {s.ora_inizio}–{s.ora_fine}</div>
                </div>
                <div style={{ fontSize: 10, fontWeight: 600, padding: "2px 8px", borderRadius: 10, background: badge.bg, color: badge.color }}>{badge.label}</div>
              </div>
            );
          })}
        </Card>
      )}
      {sessioniPassate.length > 0 && (
        <Card>
          <SectionLabel>Storico</SectionLabel>
          {sessioniPassate.map((s, i) => (
            <div key={s.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderBottom: i < sessioniPassate.length - 1 ? `0.5px solid rgba(255,255,255,0.08)` : "none" }}>
              <div style={{ width: 8, height: 8, borderRadius: "50%", background: TIPO_COLORI[s.tipo] ?? C.t2, flexShrink: 0 }} />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{s.tipo}</div>
                <div style={{ fontSize: 11, color: C.t2, marginTop: 1 }}>{formatDataLeggibile(s.data)} · {s.ora_inizio}–{s.ora_fine}</div>
              </div>
              <div style={{ fontSize: 10, fontWeight: 600, padding: "2px 8px", borderRadius: 10, background: "rgba(255,255,255,0.08)", color: C.t2 }}>Completata</div>
            </div>
          ))}
        </Card>
      )}
      {sessioni.length === 0 && richieste.length === 0 && (
        <div style={{ textAlign: "center", padding: "32px 0" }}>
          <div style={{ fontSize: 13, color: "rgba(243,238,231,0.5)", marginBottom: 8 }}>Nessuna sessione ancora</div>
          <div style={{ fontSize: 12, color: "rgba(243,238,231,0.4)" }}>Vai su "Prenota" per richiedere la tua prima sessione!</div>
        </div>
      )}
    </div>
  );
}

function SpotifyBanner({ spotifyUrl }) {
  const [data, setData]       = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!spotifyUrl) return;
    setLoading(true);
    fetch("/.netlify/functions/spotify-profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ spotifyUrl }),
    }).then(r => r.json()).then(d => { setData(d); setLoading(false); }).catch(() => setLoading(false));
  }, [spotifyUrl]);

  if (!spotifyUrl) return null;
  if (loading) return (
    <div style={{ background: "#191414", borderRadius: 12, padding: 16, display: "flex", alignItems: "center", gap: 10 }}>
      <div style={{ width: 16, height: 16, borderRadius: "50%", border: "2px solid #1DB954", borderTopColor: "transparent" }} />
      <div style={{ fontSize: 13, color: "#fff" }}>Caricamento profilo Spotify…</div>
    </div>
  );
  if (!data || data.error) return null;

  return (
    <div style={{ background: "#191414", borderRadius: 12, overflow: "hidden" }}>
      <div style={{ position: "relative", height: 130, background: data.immagine ? `url(${data.immagine}) center/cover` : "#282828" }}>
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to bottom, transparent 30%, rgba(0,0,0,0.85))" }} />
        <div style={{ position: "absolute", bottom: 12, left: 12, right: 12, display: "flex", alignItems: "flex-end", gap: 10 }}>
          {data.immagine && <img src={data.immagine} style={{ width: 52, height: 52, borderRadius: "50%", border: "2px solid #1DB954", flexShrink: 0 }} />}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: "#fff" }}>{data.nome}</div>
            <div style={{ fontSize: 11, color: "rgba(255,255,255,0.6)", marginTop: 2 }}>
              {data.followers?.toLocaleString("it-IT")} follower
              {data.generi?.length > 0 && ` · ${data.generi[0]}`}
            </div>
          </div>
          <svg width="22" height="22" viewBox="0 0 20 20" fill="#1DB954"><path d="M10 0C4.477 0 0 4.477 0 10s4.477 10 10 10 10-4.477 10-10S15.523 0 10 0zm4.586 14.424a.622.622 0 0 1-.857.207c-2.348-1.435-5.304-1.76-8.785-.964a.622.622 0 1 1-.277-1.215c3.809-.87 7.076-.496 9.712 1.115a.623.623 0 0 1 .207.857zm1.223-2.723a.78.78 0 0 1-1.072.257c-2.687-1.652-6.785-2.131-9.965-1.166a.78.78 0 0 1-.973-.519.781.781 0 0 1 .52-.973c3.632-1.102 8.147-.568 11.234 1.329a.78.78 0 0 1 .256 1.072zm.105-2.835C13.16 7.006 8.553 6.849 5.8 7.683a.937.937 0 1 1-.543-1.794c3.174-.964 8.451-.778 11.787 1.353a.937.937 0 0 1-.13 1.624z"/></svg>
        </div>
      </div>
      <div style={{ padding: "10px 12px 12px" }}>
        <div style={{ fontSize: 10, fontWeight: 700, color: "#aaa", textTransform: "uppercase", letterSpacing: "0.8px", marginBottom: 8 }}>Ultimi rilasci</div>
        {data.brani?.map((b, i) => (
          <a key={i} href={b.url} target="_blank" rel="noreferrer"
            style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 0", borderBottom: i < data.brani.length - 1 ? "0.5px solid rgba(255,255,255,0.07)" : "none", textDecoration: "none" }}>
            {b.copertina && <img src={b.copertina} style={{ width: 36, height: 36, borderRadius: 4, flexShrink: 0 }} />}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 500, color: "#fff", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{b.nome}</div>
              <div style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", marginTop: 1 }}>{b.album}</div>
            </div>
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M4 2l4 4-4 4" stroke="rgba(255,255,255,0.3)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
          </a>
        ))}
      </div>
    </div>
  );
}

function TabProfilo({ utente, profilo, onLogout, onAggiornaProfilo }) {
  const [nome, setNome]             = useState(profilo?.nome ?? "");
  const [telefono, setTelefono]     = useState(profilo?.telefono ?? "");
  const [spotifyUrl, setSpotifyUrl] = useState(profilo?.spotify_url ?? "");
  const [salvando, setSalvando]     = useState(false);
  const [toast, setToast]           = useState(false);
  const [notifiche, setNotifiche]   = useState(() => {
    try { return Notification.permission === "granted"; } catch { return false; }
  });

  useEffect(() => { setNome(profilo?.nome ?? ""); }, [profilo?.nome]);
  useEffect(() => { setTelefono(profilo?.telefono ?? ""); }, [profilo?.telefono]);
  useEffect(() => { setSpotifyUrl(profilo?.spotify_url ?? ""); }, [profilo?.spotify_url]);

  const handleSalva = async () => {
    setSalvando(true);
    try {
      await aggiornaProfilo(utente.id, { nome, telefono, spotify_url: spotifyUrl });
      const nuovoProfilo = { ...profilo, nome, telefono, spotify_url: spotifyUrl };
      onAggiornaProfilo(nuovoProfilo);
      localStorage.setItem("bc_profilo", JSON.stringify(nuovoProfilo));
      setToast(true);
      setTimeout(() => setToast(false), 2000);
    } catch { alert("Errore nel salvataggio. Riprova."); }
    finally { setSalvando(false); }
  };

  const handleAttivaNotifiche = async () => {
    const token = await richiediNotifiche(utente.id);
    if (token) {
      setNotifiche(true);
      setToast(true);
      setTimeout(() => setToast(false), 2000);
    } else {
      alert("Non è stato possibile attivare le notifiche. Controlla i permessi del browser.");
    }
  };

  return (
    <div style={{ flex: 1, overflowY: "auto", padding: "14px 16px", paddingBottom: 130, display: "flex", flexDirection: "column", gap: 12 }}>
      {toast && <div style={{ background: C.green, color: C.onAccent, borderRadius: 10, padding: "11px 14px", fontSize: 13, fontWeight: 700, textAlign: "center" }}>✓ {notifiche ? "Notifiche attivate!" : "Profilo aggiornato!"}</div>}

      <SpotifyBanner spotifyUrl={profilo?.spotify_url} />

      {!notifiche && (
        <div style={{ background: C.orangeLight, borderRadius: 12, padding: 14, display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ fontSize: 24 }}>🔔</span>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: C.orange }}>Attiva le notifiche</div>
            <div style={{ fontSize: 11, color: C.t2, marginTop: 2 }}>Ricevi aggiornamenti su sessioni e file</div>
          </div>
          <button onClick={handleAttivaNotifiche} style={{ padding: "8px 14px", borderRadius: 9, border: "none", background: C.grad, boxShadow: SOMBRA_BTN, color: C.onAccent, fontSize: 12, fontWeight: 700, cursor: "pointer", flexShrink: 0 }}>
            Attiva
          </button>
        </div>
      )}

      {notifiche && (
        <div style={{ background: C.greenLight, borderRadius: 12, padding: 14, display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 20 }}>🔔</span>
          <div style={{ fontSize: 13, fontWeight: 600, color: C.greenDark }}>Notifiche attive</div>
        </div>
      )}

      <Card>
        <SectionLabel>I tuoi dati</SectionLabel>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div>
            <SectionLabel>Nome</SectionLabel>
            <input type="text" value={nome} onChange={e => setNome(e.target.value)}
              style={{ width: "100%", padding: "11px 13px", borderRadius: 10, border: `0.5px solid ${C.border}`, fontSize: 14, boxSizing: "border-box", outline: "none" }} />
          </div>
          <div>
            <SectionLabel>Telefono</SectionLabel>
            <input type="tel" value={telefono} onChange={e => setTelefono(e.target.value)}
              style={{ width: "100%", padding: "11px 13px", borderRadius: 10, border: `0.5px solid ${C.border}`, fontSize: 14, boxSizing: "border-box", outline: "none" }} />
          </div>
          <div>
            <SectionLabel>Profilo Spotify <span style={{ fontWeight: 400, color: "rgba(243,238,231,0.4)" }}>(opzionale)</span></SectionLabel>
            <input type="url" placeholder="https://open.spotify.com/artist/..." value={spotifyUrl} onChange={e => setSpotifyUrl(e.target.value)}
              style={{ width: "100%", padding: "11px 13px", borderRadius: 10, border: `0.5px solid ${C.border}`, fontSize: 13, boxSizing: "border-box", outline: "none" }} />
          </div>
          <div>
            <SectionLabel>Email</SectionLabel>
            <div style={{ padding: "11px 13px", borderRadius: 10, border: `0.5px solid ${C.border}`, fontSize: 14, color: "rgba(243,238,231,0.5)", background: "rgba(255,255,255,0.04)" }}>{utente.email}</div>
          </div>
          <button onClick={handleSalva} disabled={salvando}
            style={{ width: "100%", padding: "13px", borderRadius: 12, border: "none", background: salvando ? "rgba(255,255,255,0.12)" : C.grad, boxShadow: SOMBRA_BTN, color: C.onAccent, fontSize: 15, fontWeight: 700, cursor: salvando ? "default" : "pointer" }}>
            {salvando ? "Salvataggio…" : "Salva modifiche"}
          </button>
        </div>
      </Card>
      <Card>
        <SectionLabel>Account</SectionLabel>
        <button onClick={onLogout}
          style={{ width: "100%", padding: "13px", borderRadius: 12, border: "none", background: "rgba(214,106,90,0.14)", color: "#EBA194", fontSize: 14, fontWeight: 600, cursor: "pointer" }}>
          Esci dall'account
        </button>
      </Card>
      <div style={{ background: C.orangeLight, borderRadius: 10, padding: "12px 14px", fontSize: 12, color: C.orange, lineHeight: 1.6 }}>
        <strong>Beatcave Studio</strong><br/>
        Per info e assistenza scrivi a <strong>info@beatcavestudio.it</strong>
      </div>
    </div>
  );
}

const CSS = `
html,body{margin:0;background:#0D0B0A;color:#F3EEE7;color-scheme:dark;-webkit-tap-highlight-color:transparent}
input,textarea{background:rgba(255,255,255,.06);color:#F3EEE7;font-family:inherit}
input::placeholder,textarea::placeholder{color:rgba(243,238,231,.4)}
button{font-family:inherit}
@font-face{font-family:'PhonkOK';src:url('/Phonk.otf') format('opentype');font-weight:100 900;font-display:swap;unicode-range:U+0020,U+0030-0039,U+0041-005A,U+0061-007A}
.ph{font-family:'PhonkOK',-apple-system,BlinkMacSystemFont,'Helvetica Neue',Arial,sans-serif;font-weight:800;text-transform:uppercase}
@keyframes saleSu{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
@keyframes entra{from{opacity:0;transform:translateY(8px) scale(.98)}to{opacity:1;transform:none}}
.stag>*{animation:saleSu .55s cubic-bezier(.2,.8,.2,1) both}
.stag>*:nth-child(2){animation-delay:.06s}.stag>*:nth-child(3){animation-delay:.12s}
.stag>*:nth-child(4){animation-delay:.18s}.stag>*:nth-child(5){animation-delay:.24s}
.stag>*:nth-child(n+6){animation-delay:.3s}
.tit{animation:entra .45s cubic-bezier(.2,.8,.2,1) both}
@media (prefers-reduced-motion:reduce){.stag>*,.tit{animation:none!important}}
`;

const ICONE = {
  home:     <path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>,
  prenota:  <><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/></>,
  sessioni: <><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></>,
  brani:    <><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></>,
  profilo:  <><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></>,
  bell:     <path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4"/>,
  back:     <path d="M15 6l-6 6 6 6"/>,
  check:    <path d="M5 12l5 5 9-10"/>,
};
function Icon({ name, size = 22 }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONE[name]}</svg>;
}

function DataBox({ iso }) {
  const d = new Date(iso + "T12:00:00");
  return (
    <div style={{ width: 50, textAlign: "center", flexShrink: 0 }}>
      <div style={{ fontSize: 11, color: C.t2 }}>{MESI_BREVI[d.getMonth()].toUpperCase()}</div>
      <div style={{ fontSize: 22, fontWeight: 600, lineHeight: 1.1 }}>{d.getDate()}</div>
    </div>
  );
}
function Conta({ a, ms = 900 }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setN(a); return; }
    let raf, t0;
    const passo = (t) => {
      if (!t0) t0 = t;
      const p = Math.min(1, (t - t0) / ms);
      setN(Math.round(a * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(passo);
    };
    raf = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(raf);
  }, [a]);
  return <>{n}</>;
}
function giornoNome(iso) {
  const w = new Date(iso + "T12:00:00").toLocaleDateString("it-IT", { weekday: "long" });
  return w.charAt(0).toUpperCase() + w.slice(1);
}
function traGiorni(iso) {
  const diff = Math.round((new Date(iso + "T12:00:00").getTime() - new Date(oggiISO() + "T12:00:00").getTime()) / 86400000);
  return diff <= 0 ? "Oggi" : diff === 1 ? "Domani" : `Tra ${diff} giorni`;
}

// ─────────────────────────────────────────────────────────
// INSTAGRAM — blocco compatto nella home (storie + ultimo post)
// Le storie e i post li inserisci tu dal gestionale (sezione Instagram).
// Se non c'è niente da mostrare, il blocco sparisce da solo.
// ─────────────────────────────────────────────────────────
const IG_USER = "beatcave_studio"; // ← cambia qui se il nome della pagina è diverso

/** Storie già viste su questo telefono (per l'anello grigio) */
function storieViste() {
  try { return JSON.parse(localStorage.getItem("bc_storie_viste") || "[]"); } catch { return []; }
}
function segnaVista(id) {
  try {
    const v = storieViste();
    if (!v.includes(id)) localStorage.setItem("bc_storie_viste", JSON.stringify([...v, id].slice(-60)));
  } catch { /* se il telefono non lo permette, pazienza */ }
}

/** Storia a tutto schermo: tocca a destra = avanti, a sinistra = indietro, dopo 5 s va avanti da sola */
function VisoreStorie({ storie, inizio, onClose }) {
  const [i, setI] = useState(inizio);
  const [durata, setDurata] = useState(5);   // secondi: 5 per le foto, la lunghezza vera per i video
  const [audio, setAudio] = useState(false); // i video partono senza audio (regola di iPhone), si attiva col tasto
  const s = storie[i];
  const èVideo = s.media === "video" && !!s.video_url;

  useEffect(() => {
    segnaVista(s.id);
    setDurata(5);
    if (èVideo) return; // nei video si passa avanti quando finiscono (vedi onEnded)
    const t = setTimeout(() => (i < storie.length - 1 ? setI(i + 1) : onClose()), 5000);
    return () => clearTimeout(t);
  }, [i]);

  const avanti = () => (i < storie.length - 1 ? setI(i + 1) : onClose());
  const indietro = () => (i > 0 ? setI(i - 1) : null);

  // createPortal = lo "stacca" dalla pagina e lo mostra davvero a tutto schermo
  return createPortal(
    <div style={{ position: "fixed", inset: 0, zIndex: 9999, background: "#000", display: "flex", flexDirection: "column", fontFamily: "'SF Pro Text','Helvetica Neue',Arial,sans-serif", animation: "bcIgIn .22s ease" }}>
      <style>{`@keyframes bcIgIn{from{opacity:0;transform:scale(.96)}to{opacity:1;transform:none}} @keyframes bcIgBar{from{width:0}to{width:100%}}`}</style>
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, padding: "calc(env(safe-area-inset-top,0px) + 12px) 12px 0", zIndex: 2, background: "linear-gradient(180deg,rgba(0,0,0,0.55),transparent)" }}>
        <div style={{ display: "flex", gap: 4 }}>
          {storie.map((x, k) => (
            <div key={x.id} style={{ flex: 1, height: 3, borderRadius: 2, background: "rgba(255,255,255,0.3)", overflow: "hidden" }}>
              <div style={{ height: "100%", background: "#fff", width: k < i ? "100%" : 0, animation: k === i ? `bcIgBar ${durata}s linear forwards` : "none" }} />
            </div>
          ))}
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 4px 16px" }}>
          <span style={{ fontSize: 14, fontWeight: 600, color: "#fff" }}>@{IG_USER}{s.titolo ? ` · ${s.titolo}` : ""}</span>
          <button onClick={onClose} aria-label="Chiudi" style={{ border: "none", background: "rgba(255,255,255,0.18)", color: "#fff", width: 34, height: 34, borderRadius: 17, fontSize: 18, cursor: "pointer" }}>✕</button>
        </div>
      </div>
      {èVideo ? (
        <video key={s.id} src={s.video_url} poster={s.immagine} autoPlay playsInline muted={!audio}
          onLoadedMetadata={e => setDurata(Math.min(60, Math.max(1, e.currentTarget.duration || 5)))}
          onEnded={avanti}
          onError={avanti}
          style={{ flex: 1, minHeight: 0, width: "100%", objectFit: "contain", background: "#000" }} />
      ) : (
        <img src={s.immagine} alt="" style={{ flex: 1, minHeight: 0, width: "100%", objectFit: "contain" }} />
      )}
      {èVideo && (
        <button onClick={() => setAudio(a => !a)} aria-label={audio ? "Disattiva audio" : "Attiva audio"}
          style={{ position: "absolute", right: 14, bottom: "calc(env(safe-area-inset-bottom,0px) + 22px)", zIndex: 3, border: "none", background: "rgba(0,0,0,0.55)", color: "#fff", height: 38, padding: "0 16px", borderRadius: 19, fontSize: 13, cursor: "pointer" }}>
          {audio ? "🔊 Audio" : "🔇 Tocca per l'audio"}
        </button>
      )}
      <div onClick={indietro} style={{ position: "absolute", top: 90, bottom: 90, left: 0, width: "35%" }} />
      <div onClick={avanti}   style={{ position: "absolute", top: 90, bottom: 90, right: 0, width: "65%" }} />
    </div>,
    document.body
  );
}

function BloccoInstagram() {
  const [storie, setStorie] = useState([]);
  const [post, setPost]     = useState(null);
  const [aperta, setAperta] = useState(null); // indice della storia aperta
  const [viste, setViste]   = useState(storieViste());

  useEffect(() => {
    const adesso = encodeURIComponent(new Date().toISOString());
    supaReq(`/instagram_contenuti?tipo=eq.storia&scade_il=gt.${adesso}&order=created_at.asc`)
      .then(r => setStorie(Array.isArray(r) ? r : [])).catch(() => {});
    supaReq(`/instagram_contenuti?tipo=eq.post&order=created_at.desc&limit=1`)
      .then(r => setPost(Array.isArray(r) && r[0] ? r[0] : null)).catch(() => {});
  }, []);

  if (storie.length === 0 && !post) return null;

  // prima le storie nuove, poi quelle già viste
  const ordinate = [...storie].sort((a, b) => Number(viste.includes(a.id)) - Number(viste.includes(b.id)));

  return (
    <Card style={{ padding: "12px 14px", display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span className="ph" style={{ fontSize: 10, color: C.t2, letterSpacing: "1.4px" }}>Instagram</span>
        <a href={`https://instagram.com/${IG_USER}`} target="_blank" rel="noopener noreferrer" style={{ fontSize: 12, color: C.orange, textDecoration: "none" }}>@{IG_USER}</a>
      </div>

      {ordinate.length > 0 && (
        <div style={{ display: "flex", gap: 14, overflowX: "auto", paddingBottom: 2, scrollbarWidth: "none" }}>
          {ordinate.map((s, k) => {
            const vista = viste.includes(s.id);
            return (
              <button key={s.id} onClick={() => setAperta(k)} aria-label={`Apri storia ${s.titolo || ""}`}
                style={{ border: "none", background: "transparent", padding: 0, cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 5, flex: "none", color: "inherit" }}>
                <span style={{ width: 56, height: 56, borderRadius: "50%", padding: 2.5, boxSizing: "border-box", background: vista ? "rgba(255,255,255,0.22)" : C.grad, display: "block", position: "relative" }}>
                  {s.media === "video" && <span style={{ position: "absolute", right: -1, bottom: -1, zIndex: 2, width: 18, height: 18, borderRadius: "50%", background: "#0D0B0A", border: "1.5px solid rgba(255,255,255,0.3)", color: "#fff", fontSize: 7, display: "flex", alignItems: "center", justifyContent: "center" }}>▶</span>}
                  <img src={s.immagine} alt="" style={{ width: "100%", height: "100%", borderRadius: "50%", objectFit: "cover", border: "2px solid #0D0B0A", boxSizing: "border-box", display: "block" }} />
                </span>
                <span style={{ fontSize: 10, color: vista ? C.t2 : C.t1, maxWidth: 60, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.titolo || "Storia"}</span>
              </button>
            );
          })}
        </div>
      )}

      {post && (
        <a href={post.link || `https://instagram.com/${IG_USER}`} target="_blank" rel="noopener noreferrer"
          style={{ display: "flex", alignItems: "center", gap: 12, padding: 8, borderRadius: 14, background: "rgba(0,0,0,0.28)", textDecoration: "none", color: "inherit" }}>
          <img src={post.immagine} alt="" style={{ width: 44, height: 44, borderRadius: 10, objectFit: "cover", flex: "none" }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="ph" style={{ fontSize: 9, color: C.orange, letterSpacing: "1.2px" }}>Ultimo post</div>
            <div style={{ fontSize: 13, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", marginTop: 2 }}>{post.titolo || "Guarda su Instagram"}</div>
          </div>
          <span style={{ color: C.t2, fontSize: 18, flex: "none" }}>›</span>
        </a>
      )}

      {aperta !== null && (
        <VisoreStorie storie={ordinate} inizio={aperta} onClose={() => { setAperta(null); setViste(storieViste()); }} />
      )}
    </Card>
  );
}

function TabHome({ utente, onPrenota, onPacchetti }) {
  const [sessioni, setSessioni]   = useState([]);
  const [disp, setDisp]           = useState([]);
  const [richieste, setRichieste] = useState([]);
  const [pacchetti, setPacchetti] = useState([]);
  const [loading, setLoading]     = useState(true);

  useEffect(() => {
    Promise.all([
      fetchPacchettiCliente(utente.email).catch(() => []),
      fetchSessioniCliente(utente.email).catch(() => []),
      fetchDisponibilita().catch(() => []),
      fetchRichiesteCliente(utente.id).catch(() => []),
    ]).then(([p, s, d, r]) => { setPacchetti(p); setSessioni(s); setDisp(d); setRichieste(r); setLoading(false); });
  }, []);

  const oggi = oggiISO();
  const future = sessioni
    .filter(s => s.data >= oggi)
    .sort((a, b) => (a.data + a.ora_inizio).localeCompare(b.data + b.ora_inizio));
  const prossima = future[0];
  const altre = future.slice(1, 4);
  const liberi = disp.filter(d => d.data >= oggi).slice(0, 3);
  const attesa = richieste.filter(r => r.stato === "in_attesa");

  if (loading) return <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, color: C.t2 }}>Caricamento…</div>;

  const btnGrad = { border: "none", background: C.grad, boxShadow: SOMBRA_BTN, color: C.onAccent, fontWeight: 600, cursor: "pointer" };

  return (
    <div className="stag" style={{ flex: 1, overflowY: "auto", padding: "14px 16px", paddingBottom: 130, display: "flex", flexDirection: "column", gap: 12 }}>

      {prossima ? (
        <>
          <div style={{ borderRadius: 24, padding: 18, background: "linear-gradient(145deg,rgba(227,194,156,0.28),rgba(181,135,99,0.06))", border: "1px solid rgba(227,194,156,0.3)", boxShadow: SOMBRA_HERO, display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span className="ph" style={{ fontSize: 11, color: C.orange, letterSpacing: 1.6 }}>Prossima sessione</span>
              <span style={{ fontSize: 11, padding: "4px 10px", borderRadius: 999, background: badgeSessione(prossima.stato).bg, color: badgeSessione(prossima.stato).color }}>{badgeSessione(prossima.stato).label}</span>
            </div>
            <div className="ph" style={{ fontSize: 28, lineHeight: 1.1, letterSpacing: 0.3 }}>{noAcc(giornoNome(prossima.data))} {new Date(prossima.data + "T12:00:00").getDate()} {MESI_BREVI[new Date(prossima.data + "T12:00:00").getMonth()].toLowerCase()}</div>
            <div style={{ fontSize: 17 }}>{prossima.ora_inizio} – {prossima.ora_fine} · {prossima.tipo}</div>
            <div style={{ alignSelf: "flex-start", fontSize: 13, padding: "6px 12px", borderRadius: 999, background: "rgba(0,0,0,0.28)" }}>{traGiorni(prossima.data)}</div>
          </div>

          {altre.length > 0 && <SectionLabel>Altre sessioni</SectionLabel>}
          {altre.map(s => {
            const b = badgeSessione(s.stato);
            return (
              <Card key={s.id} style={{ display: "flex", alignItems: "center", gap: 14, padding: "14px 16px" }}>
                <DataBox iso={s.data} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 16, fontWeight: 600 }}>{s.ora_inizio} – {s.ora_fine}</div>
                  <div style={{ fontSize: 12, color: C.t2 }}>{giornoNome(s.data)} · {s.tipo}</div>
                </div>
                <span style={{ fontSize: 11, padding: "4px 10px", borderRadius: 999, background: b.bg, color: b.color }}>{b.label}</span>
              </Card>
            );
          })}

          <Card style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", fontSize: 13, color: C.t2 }}>
            <span style={{ color: C.orange, flexShrink: 0 }}><Icon name="bell" /></span>
            Ti avviseremo 24 ore e 1 ora prima di ogni sessione.
          </Card>
        </>
      ) : (
        <>
          <Card style={{ padding: 18 }}>
            <div style={{ fontSize: 18, fontWeight: 600 }}>Nessuna sessione in programma</div>
            <div style={{ fontSize: 14, color: C.t2, marginTop: 4, lineHeight: 1.45 }}>Scegli uno dei prossimi slot liberi e prenota in pochi tap.</div>
          </Card>
          <SectionLabel>Prossimi slot liberi</SectionLabel>
          {liberi.length === 0 && <div style={{ fontSize: 13, color: C.t2, padding: "8px 2px" }}>Nessuno slot libero al momento: controlla di nuovo presto.</div>}
          {liberi.map(s => (
            <Card key={s.id} style={{ display: "flex", alignItems: "center", gap: 14, padding: "14px 16px" }}>
              <DataBox iso={s.data} />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 16, fontWeight: 600 }}>{s.ora_inizio} – {s.ora_fine}</div>
                <div style={{ fontSize: 12, color: C.t2 }}>{giornoNome(s.data)} · 2 ore</div>
              </div>
              <button className="ph" onClick={() => onPrenota(s.data)} style={{ ...btnGrad, height: 36, padding: "0 16px", borderRadius: 12, fontSize: 12, letterSpacing: 0.8 }}>Prenota</button>
            </Card>
          ))}
        </>
      )}

      {(() => {
        const attivo = pacchetti.find(p => !statoPacchetto(p, sessioni).completo);
        if (!attivo) return null;
        const st = statoPacchetto(attivo, sessioni);
        const perc = attivo.num ? Math.min(100, (st.fatte / attivo.num) * 100) : 0;
        return (
          <button onClick={onPacchetti} aria-label="Apri i tuoi pacchetti" style={{ border: "none", background: "transparent", padding: 0, textAlign: "left", color: "inherit", width: "100%", cursor: "pointer", fontFamily: "inherit" }}>
            <Card style={{ padding: "12px 16px", display: "flex", flexDirection: "column", gap: 9 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: 15, fontWeight: 600 }}>{attivo.nome}</span>
                <span className="ph" style={{ fontSize: 13, color: C.orange }}>{st.fatte}/{attivo.num}</span>
              </div>
              <div style={{ height: 6, borderRadius: 3, background: "rgba(0,0,0,0.35)", boxShadow: "inset 0 1px 2px rgba(0,0,0,0.5)" }}>
                <div style={{ width: `${perc}%`, height: "100%", borderRadius: 3, background: C.grad, boxShadow: "0 0 10px rgba(227,194,156,0.5)" }} />
              </div>
            </Card>
          </button>
        );
      })()}

      {attesa.length > 0 && (
        <Card>
          <SectionLabel>In attesa di conferma</SectionLabel>
          {attesa.map((r, i) => (
            <div key={r.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 0", borderTop: i ? "0.5px solid rgba(255,255,255,0.08)" : "none" }}>
              <div style={{ fontSize: 13 }}>{r.tipo} · {formatDataLeggibile(r.data)}</div>
              <span style={{ fontSize: 11, padding: "3px 9px", borderRadius: 999, background: C.amberLight, color: C.amberDark }}>In attesa</span>
            </div>
          ))}
        </Card>
      )}

      <BloccoInstagram />

      {prossima ? (
        <button className="ph" onClick={() => onPrenota()} style={{ ...btnGrad, height: 54, borderRadius: 18, fontSize: 13, letterSpacing: 0.8, marginTop: 4 }}>Prenota una nuova sessione</button>
      ) : (
        <button onClick={() => onPrenota()} style={{ height: 50, borderRadius: 16, fontSize: 15, border: `1px solid ${C.border}`, background: "rgba(255,255,255,0.06)", color: C.t1, cursor: "pointer" }}>Vedi tutto il calendario</button>
      )}
    </div>
  );
}

function RigaPacchetto({ stato, titolo, sotto, azione }) {
  const icona = stato === "fatta"
    ? <span style={{ width: 26, height: 26, borderRadius: "50%", background: C.greenLight, color: C.green, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Icon name="check" size={14} /></span>
    : stato === "programmata"
    ? <span style={{ width: 26, height: 26, borderRadius: "50%", border: "1.5px solid rgba(227,194,156,0.7)", boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><span style={{ width: 8, height: 8, borderRadius: "50%", background: C.orange }} /></span>
    : <span style={{ width: 26, height: 26, borderRadius: "50%", border: "1.5px dashed rgba(227,194,156,0.6)", boxSizing: "border-box", flexShrink: 0 }} />;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "8px 0", borderTop: "1px solid rgba(255,255,255,0.07)" }}>
      {icona}
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 14, fontWeight: 500 }}>{titolo}</div>
        <div style={{ fontSize: 12, color: C.t2 }}>{sotto}</div>
      </div>
      {azione}
    </div>
  );
}

function TabPacchetti({ utente, onPrenota }) {
  const [pacchetti, setPacchetti] = useState([]);
  const [sessioni, setSessioni]   = useState([]);
  const [loading, setLoading]     = useState(true);

  useEffect(() => {
    Promise.all([
      fetchPacchettiCliente(utente.email).catch(() => []),
      fetchSessioniCliente(utente.email).catch(() => []),
    ]).then(([p, s]) => { setPacchetti(p); setSessioni(s); setLoading(false); });
  }, []);

  if (loading) return <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, color: C.t2 }}>Caricamento…</div>;

  const dati = pacchetti.map(p => ({ p, st: statoPacchetto(p, sessioni) }));
  const attivi = dati.filter(d => !d.st.completo);
  const completati = dati.filter(d => d.st.completo);
  const oggi = oggiISO();

  return (
    <div className="stag" style={{ flex: 1, overflowY: "auto", padding: "14px 16px", paddingBottom: 130, display: "flex", flexDirection: "column", gap: 14 }}>
      {dati.length === 0 && (
        <Card style={{ padding: 18 }}>
          <div style={{ fontSize: 18, fontWeight: 600 }}>Nessun pacchetto</div>
          <div style={{ fontSize: 14, color: C.t2, marginTop: 4, lineHeight: 1.45 }}>Quando lo studio ti assegna un pacchetto lo trovi qui, con le sessioni usate e quelle ancora da prenotare.</div>
        </Card>
      )}

      {attivi.map(({ p, st }) => {
        const perc = p.num ? Math.min(100, (st.fatte / p.num) * 100) : 0;
        return (
          <div key={p.id} style={{ borderRadius: 24, padding: 18, background: "linear-gradient(145deg,rgba(227,194,156,0.26),rgba(181,135,99,0.05))", border: "1px solid rgba(227,194,156,0.3)", boxShadow: SOMBRA_HERO }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span className="ph" style={{ fontSize: 11, color: C.orange, letterSpacing: 1.6 }}>Pacchetto attivo</span>
              <span style={{ fontSize: 11, padding: "4px 10px", borderRadius: 999, background: p.pagato ? C.greenLight : C.amberLight, color: p.pagato ? C.green : C.amber }}>{p.pagato ? "Pagato" : "Da saldare"}</span>
            </div>
            <div style={{ fontSize: 24, fontWeight: 600, letterSpacing: -0.4, marginTop: 6 }}>{p.nome}</div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 6, marginTop: 8 }}>
              <span className="ph" style={{ fontSize: 64, lineHeight: 1 }}><Conta a={st.fatte} /></span>
              <span style={{ fontSize: 15, color: C.t2 }}>di {p.num} sessioni usate</span>
            </div>
            <div style={{ height: 8, borderRadius: 4, background: "rgba(0,0,0,0.35)", boxShadow: "inset 0 1px 3px rgba(0,0,0,0.55)", margin: "8px 0 12px" }}>
              <div style={{ width: `${perc}%`, height: "100%", borderRadius: 4, background: C.grad, boxShadow: "0 0 12px rgba(227,194,156,0.55)" }} />
            </div>
            {st.collegate.map(s => (
              <RigaPacchetto key={s.id} stato={s.data < oggi ? "fatta" : "programmata"} titolo={s.tipo}
                sotto={`${formatDataLeggibile(s.data)} · ${s.ora_inizio} – ${s.ora_fine}${s.data >= oggi ? " · programmata" : ""}`} />
            ))}
            {st.resto > 0 && (
              <RigaPacchetto stato="libera"
                titolo={st.resto === 1 ? `Sessione ${st.collegate.length + 1}` : `${st.resto} sessioni`}
                sotto="Ancora da prenotare"
                azione={<button className="ph" onClick={onPrenota} style={{ height: 34, padding: "0 16px", borderRadius: 12, border: "none", background: C.grad, boxShadow: SOMBRA_BTN, color: C.onAccent, fontSize: 12, letterSpacing: 0.8, cursor: "pointer" }}>Prenota</button>} />
            )}
          </div>
        );
      })}

      {completati.length > 0 && <SectionLabel>Precedenti</SectionLabel>}
      {completati.map(({ p }) => (
        <Card key={p.id} style={{ display: "flex", alignItems: "center", gap: 14, padding: "14px 16px", opacity: 0.85 }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 15, fontWeight: 600 }}>{p.nome}</div>
            <div style={{ fontSize: 12, color: C.t2 }}>{p.num} di {p.num} sessioni usate</div>
          </div>
          <span style={{ fontSize: 11, padding: "4px 10px", borderRadius: 999, background: "rgba(255,255,255,0.08)", color: C.t2 }}>Completato</span>
        </Card>
      ))}
    </div>
  );
}

export default function App() {
  const [utente, setUtente]           = useState(null);
  const [profilo, setProfilo]         = useState(null);
  const [tab, setTab]                 = useState("home");
  const [giornoPrenota, setGiornoPrenota] = useState(null);
  const [loading, setLoading]         = useState(true);
  const [modalReset, setModalReset]   = useState(false);
  const [resetToken, setResetToken]   = useState("");
  const [nuovaPassword, setNuovaPass] = useState("");
  const [resettando, setResettando]   = useState(false);

  useEffect(() => {
    const hash = window.location.hash;
    if (hash.includes("type=recovery")) {
      const params = new URLSearchParams(hash.replace("#", ""));
      const accessToken = params.get("access_token");
      if (accessToken) { setModalReset(true); setResetToken(accessToken); }
    }
    const savedProfilo = localStorage.getItem("bc_profilo");
    if (savedProfilo) { try { setProfilo(JSON.parse(savedProfilo)); } catch {} }
    const saved = localStorage.getItem("bc_utente");
    if (saved) {
      try {
        const u = JSON.parse(saved);
        setUtente(u);
        fetchProfilo(u.id).then(p => {
          if (p) { setProfilo(p); localStorage.setItem("bc_profilo", JSON.stringify(p)); }
        }).catch(() => {});
      } catch { localStorage.removeItem("bc_utente"); }
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!utente) return;
    try {
      const messaging = getMessaging(firebaseApp);
      onMessage(messaging, (payload) => {
        const { title, body } = payload.notification ?? {};
        if (title) new Notification(title, { body, icon: "/logo.png" });
      });
    } catch { /* browser non supporta */ }
  }, [utente]);

  const handleLogin = async (u) => {
    setUtente(u);
    localStorage.setItem("bc_utente", JSON.stringify(u));
    try {
      const p = await fetchProfilo(u.id);
      if (p) { setProfilo(p); localStorage.setItem("bc_profilo", JSON.stringify(p)); }
    } catch {}
  };

  const handleLogout = async () => {
    if (utente) await esci(utente.token).catch(() => {});
    setUtente(null);
    setProfilo(null);
    setTab("home");
    localStorage.removeItem("bc_utente");
  };

  const vaiPrenota = (giorno) => { setGiornoPrenota(giorno ?? null); setTab("prenota"); };

  if (loading) return <LoadingScreen />;
  if (!utente) return <><style>{CSS}</style><SchermatAuth onLogin={handleLogin} /></>;

  const nome = (profilo?.nome ?? utente.email.split("@")[0]).split(" ")[0];
  const TABS = [
    { id: "home",     label: "Home" },
    { id: "prenota",  label: "Prenota" },
    { id: "sessioni", label: "Sessioni" },
    { id: "brani",    label: "Brani" },
    { id: "profilo",  label: "Profilo" },
  ];
  const TITOLI = { home: `Ciao, ${nome}`, prenota: "Prenota", sessioni: "Sessioni", brani: "I tuoi brani", profilo: "Profilo", pacchetti: "I tuoi pacchetti" };

  return (
    <div style={{ maxWidth: 430, margin: "0 auto", minHeight: "100dvh", background: C.dark, color: C.t1, position: "relative", display: "flex", flexDirection: "column", fontFamily: "-apple-system,'SF Pro Display','SF Pro Text','Helvetica Neue',Arial,sans-serif", WebkitFontSmoothing: "antialiased" }}>
      <style>{CSS}</style>

      <div style={{ position: "fixed", inset: 0, overflow: "hidden", pointerEvents: "none", zIndex: 0 }}>
        <div style={{ position: "absolute", top: -140, left: -100, width: 440, height: 440, borderRadius: "50%", background: "radial-gradient(circle,rgba(176,122,86,0.34),rgba(176,122,86,0) 70%)" }} />
        <div style={{ position: "absolute", top: "45%", right: -160, width: 400, height: 400, borderRadius: "50%", background: "radial-gradient(circle,rgba(201,170,130,0.16),rgba(201,170,130,0) 70%)" }} />
        <div style={{ position: "absolute", bottom: -140, left: -80, width: 380, height: 380, borderRadius: "50%", background: "radial-gradient(circle,rgba(120,96,74,0.22),rgba(120,96,74,0) 70%)" }} />
      </div>

      {modalReset && (
        <div style={{ position: "fixed", inset: 0, zIndex: 200, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
          <div style={{ background: "#1B1814", border: `1px solid ${C.border}`, borderRadius: 20, padding: 24, width: "100%", maxWidth: 380 }}>
            <div style={{ fontSize: 17, fontWeight: 600, marginBottom: 16 }}>Nuova password</div>
            <input type="password" placeholder="Nuova password" value={nuovaPassword} onChange={e => setNuovaPass(e.target.value)}
              style={{ width: "100%", padding: "11px 13px", borderRadius: 12, border: `0.5px solid ${C.border}`, fontSize: 14, boxSizing: "border-box", outline: "none", marginBottom: 12 }} />
            <button onClick={async () => {
              setResettando(true);
              try {
                await aggiornaPassword(resetToken, nuovaPassword);
                setModalReset(false);
                alert("Password aggiornata! Ora puoi accedere.");
              } catch { alert("Errore. Riprova."); }
              finally { setResettando(false); }
            }} style={{ width: "100%", padding: "13px", borderRadius: 14, border: "none", background: C.grad, boxShadow: SOMBRA_BTN, color: C.onAccent, fontSize: 15, fontWeight: 600, cursor: "pointer" }}>
              {resettando ? "Salvataggio…" : "Salva nuova password"}
            </button>
          </div>
        </div>
      )}

      <div style={{ position: "relative", zIndex: 1, padding: "calc(env(safe-area-inset-top, 0px) + 16px) 20px 4px", flexShrink: 0 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <img src="/logo.png" alt="Beatcave Studio" style={{ height: 26, width: "auto", filter: "brightness(0) invert(1)", display: "block" }} />
          <button onClick={() => setTab("profilo")} aria-label="Profilo" style={{ width: 40, height: 40, borderRadius: "50%", border: "none", background: C.grad, boxShadow: SOMBRA_BTN, color: C.onAccent, fontSize: 15, fontWeight: 600, cursor: "pointer" }}>
            {nome.charAt(0).toUpperCase()}
          </button>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 14 }}>
          {tab === "pacchetti" && (
            <button onClick={() => setTab("home")} aria-label="Indietro" style={{ width: 44, height: 44, borderRadius: "50%", border: `1px solid ${C.border}`, background: VETRO, boxShadow: SOMBRA_CARD, color: C.t1, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}>
              <Icon name="back" />
            </button>
          )}
          <h1 key={tab} className="ph tit" style={{ margin: 0, fontSize: tab === "pacchetti" ? 26 : 32, lineHeight: 1.05, letterSpacing: 0.4 }}>{noAcc(TITOLI[tab])}</h1>
        </div>
        {tab === "home" && <div style={{ fontSize: 14, color: C.t2, marginTop: 2 }}>Benvenuto nel tuo studio.</div>}
      </div>

      <div style={{ position: "relative", zIndex: 1, flex: 1, display: "flex", flexDirection: "column" }}>
        {tab === "home"     && <TabHome     utente={utente} onPrenota={vaiPrenota} onPacchetti={() => setTab("pacchetti")} />}
        {tab === "pacchetti" && <TabPacchetti utente={utente} onPrenota={() => vaiPrenota()} />}
        {tab === "prenota"  && <TabPrenota  key={giornoPrenota ?? "x"} utente={utente} profilo={profilo} giornoIniziale={giornoPrenota} />}
        {tab === "sessioni" && <TabSessioni utente={utente} />}
        {tab === "brani"    && <TabBrani    utente={utente} />}
        {tab === "profilo"  && <TabProfilo  utente={utente} profilo={profilo} onLogout={handleLogout} onAggiornaProfilo={setProfilo} />}
      </div>

      <div style={{ position: "fixed", bottom: "calc(env(safe-area-inset-bottom, 0px) + 12px)", left: "50%", transform: "translateX(-50%)", width: "calc(100% - 32px)", maxWidth: 398, height: 68, borderRadius: 26, background: "rgba(32,28,24,0.72)", boxShadow: SOMBRA_BAR, backdropFilter: "blur(24px)", WebkitBackdropFilter: "blur(24px)", border: `1px solid ${C.border}`, display: "grid", gridTemplateColumns: "repeat(5,1fr)", zIndex: 50 }}>
        {TABS.map(t => {
          const on = (tab === "pacchetti" ? "home" : tab) === t.id;
          return (
            <button key={t.id} onClick={() => t.id === "prenota" ? vaiPrenota() : setTab(t.id)}
              style={{ margin: "6px 2px", borderRadius: 20, border: "none", background: on ? "rgba(227,194,156,0.16)" : "transparent", color: on ? C.t1 : C.t2, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 3, fontSize: 11, cursor: "pointer" }}>
              <Icon name={t.id} />
              {t.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
