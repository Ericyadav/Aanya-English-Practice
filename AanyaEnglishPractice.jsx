import React, { useState, useEffect, useRef, useCallback } from "react";
import { Mic, MicOff, PhoneOff, Keyboard, Send, Flame, X, Volume2, VolumeX, Check } from "lucide-react";

/* ---------------------------------------------------------------
   Tokens
   Ink        #0F1220  base background
   Dusk       #1B1E33  panels / call surface
   Duskline   #2A2E4A  hairlines on dusk
   Marigold   #F2A33D  primary accent (call-to-action, avatar core)
   Ember      #FF6B57  recording / end-call
   Sprout     #7BD3A1  success / streak
   Mist       #C9CDE0  secondary text on dark
   Cream      #F7F4EC  primary text on dark
------------------------------------------------------------------ */
const C = {
  ink: "#0F1220",
  dusk: "#1B1E33",
  duskline: "#2A2E4A",
  marigold: "#F2A33D",
  marigoldDim: "#7A5A2A",
  ember: "#FF6B57",
  sprout: "#7BD3A1",
  mist: "#C9CDE0",
  cream: "#F7F4EC",
};

const TOPICS = [
  { id: "daily", label: "Daily life", opener: "Hi, I'm Aanya! Kaise ho? So tell me — what did you do today, from morning to now?" },
  { id: "work", label: "Work & study", opener: "Hey! I'm Aanya. Let's talk about work — what do you do, and what was one thing that happened today?" },
  { id: "travel", label: "Travel", opener: "Hi there, I'm Aanya! If you could travel anywhere next month, where would you go, and why?" },
  { id: "food", label: "Food", opener: "Hi! I'm Aanya. I'm curious — what did you eat today that you really enjoyed?" },
  { id: "movies", label: "Movies & shows", opener: "Hey! I'm Aanya. Have you watched any good movie or show recently? Tell me about it." },
];

const STORAGE_KEY = "aanya-streak-data";
const DAILY_GOAL_SECONDS = 5 * 60;
const MIN_SESSION_SECONDS_TO_COUNT = 20;

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}
function daysAgoStr(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
}
function fmtTime(sec) {
  const m = Math.floor(sec / 60).toString().padStart(2, "0");
  const s = Math.floor(sec % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

/* ---------------------------------------------------------------
   Speech recognition hook (graceful fallback if unsupported)
------------------------------------------------------------------ */
function useSpeechRecognition({ onFinal, onInterim }) {
  const recRef = useRef(null);
  const [supported, setSupported] = useState(true);
  const [listening, setListening] = useState(false);

  useEffect(() => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      setSupported(false);
      return;
    }
    const rec = new SR();
    rec.continuous = false;
    rec.interimResults = true;
    rec.lang = "en-IN";
    rec.onresult = (e) => {
      let interim = "";
      let final = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) final += t;
        else interim += t;
      }
      if (interim) onInterim(interim);
      if (final) onFinal(final.trim());
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recRef.current = rec;
    return () => {
      try {
        rec.stop();
      } catch (e) {}
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const start = useCallback(() => {
    if (!recRef.current) return;
    try {
      recRef.current.start();
      setListening(true);
    } catch (e) {
      /* already started */
    }
  }, []);
  const stop = useCallback(() => {
    if (!recRef.current) return;
    try {
      recRef.current.stop();
    } catch (e) {}
    setListening(false);
  }, []);

  return { supported, listening, start, stop };
}

function speak(text, { onStart, onEnd } = {}) {
  if (!window.speechSynthesis) {
    onEnd && onEnd();
    return;
  }
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.rate = 0.96;
  utter.pitch = 1.05;
  const voices = window.speechSynthesis.getVoices();
  const preferred =
    voices.find((v) => /en-IN/i.test(v.lang) && /female/i.test(v.name)) ||
    voices.find((v) => /en-IN/i.test(v.lang)) ||
    voices.find((v) => /en-GB|en-US/i.test(v.lang) && /female/i.test(v.name)) ||
    voices.find((v) => /^en/i.test(v.lang));
  if (preferred) utter.voice = preferred;
  utter.onstart = () => onStart && onStart();
  utter.onend = () => onEnd && onEnd();
  utter.onerror = () => onEnd && onEnd();
  window.speechSynthesis.speak(utter);
}

/* ---------------------------------------------------------------
   Avatar orb
------------------------------------------------------------------ */
function Avatar({ state }) {
  // state: idle | listening | thinking | speaking
  return (
    <div className="relative flex items-center justify-center" style={{ width: "min(58vw, 280px)", height: "min(58vw, 280px)" }}>
      {(state === "listening" || state === "speaking") && (
        <>
          <span className="orb-ring" style={{ animationDelay: "0s" }} />
          <span className="orb-ring" style={{ animationDelay: "0.7s" }} />
          <span className="orb-ring" style={{ animationDelay: "1.4s" }} />
        </>
      )}
      <div
        className={`orb-core orb-${state}`}
        style={{
          background: `radial-gradient(circle at 32% 28%, #FFD79A 0%, ${C.marigold} 45%, #C9762A 100%)`,
        }}
      >
        <div className="orb-face">
          <span className="orb-eye" />
          <span className="orb-eye" />
          <div className={`orb-mouth ${state === "speaking" ? "orb-mouth-talk" : ""}`} />
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------
   Streak dots
------------------------------------------------------------------ */
function StreakStrip({ practicedDates, streak }) {
  const days = [6, 5, 4, 3, 2, 1, 0].map((n) => daysAgoStr(n));
  const labels = days.map((d) => new Date(d).toLocaleDateString("en-US", { weekday: "narrow" }));
  return (
    <div className="flex items-center gap-4 rounded-2xl px-5 py-4" style={{ background: C.dusk, border: `1px solid ${C.duskline}` }}>
      <div className="flex items-center gap-2 shrink-0">
        <Flame size={22} color={streak > 0 ? C.marigold : C.mist} fill={streak > 0 ? C.marigold : "none"} />
        <div>
          <div className="text-xl font-semibold leading-none" style={{ color: C.cream, fontFamily: "'Fraunces', serif" }}>
            {streak}
          </div>
          <div className="text-[11px] uppercase tracking-wide" style={{ color: C.mist }}>
            day streak
          </div>
        </div>
      </div>
      <div className="flex-1 flex justify-between gap-1.5">
        {days.map((d, i) => (
          <div key={d} className="flex flex-col items-center gap-1.5">
            <div
              className="rounded-full"
              style={{
                width: 10,
                height: 10,
                background: practicedDates.includes(d) ? C.sprout : "transparent",
                border: `1.5px solid ${practicedDates.includes(d) ? C.sprout : C.duskline}`,
              }}
            />
            <span className="text-[10px]" style={{ color: C.mist }}>
              {labels[i]}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------
   Home screen
------------------------------------------------------------------ */
function HomeScreen({ streakData, topic, setTopic, onStart }) {
  const goalPct = Math.min(100, Math.round((streakData.todayMinutes || 0) * 60 * 100 / DAILY_GOAL_SECONDS));
  return (
    <div className="min-h-screen w-full flex flex-col" style={{ background: C.ink }}>
      <div className="mx-auto w-full max-w-md flex-1 flex flex-col px-6 pt-10 pb-8">
        <div className="flex items-center justify-between">
          <span
            className="text-xs tracking-[0.2em] uppercase px-3 py-1 rounded-full"
            style={{ color: C.marigold, border: `1px solid ${C.marigoldDim}` }}
          >
            Hindi → English
          </span>
          <LanguagePicker />
        </div>

        <div className="mt-10">
          <h1
            className="text-4xl leading-[1.05]"
            style={{ color: C.cream, fontFamily: "'Fraunces', serif", fontWeight: 600 }}
          >
            Speak with
            <br />
            <span style={{ color: C.marigold }}>Aanya</span> today.
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed" style={{ color: C.mist }}>
            A five-minute video call, every day. Talk freely — Aanya listens, replies out loud, and
            gently helps your English along the way.
          </p>
        </div>

        <div className="mt-8">
          <StreakStrip practicedDates={streakData.practicedDates} streak={streakData.streak} />
        </div>

        <div className="mt-4 rounded-2xl px-5 py-4" style={{ background: C.dusk, border: `1px solid ${C.duskline}` }}>
          <div className="flex items-center justify-between text-[13px]" style={{ color: C.mist }}>
            <span>Today's goal</span>
            <span style={{ color: C.cream }}>{Math.min(5, (streakData.todayMinutes || 0)).toFixed(1)} / 5 min</span>
          </div>
          <div className="mt-2 h-1.5 rounded-full overflow-hidden" style={{ background: C.duskline }}>
            <div className="h-full rounded-full" style={{ width: `${goalPct}%`, background: C.sprout, transition: "width 0.4s ease" }} />
          </div>
        </div>

        <div className="mt-8">
          <div className="text-xs uppercase tracking-wide mb-3" style={{ color: C.mist }}>
            Choose a topic
          </div>
          <div className="flex flex-wrap gap-2">
            {TOPICS.map((t) => (
              <button
                key={t.id}
                onClick={() => setTopic(t)}
                className="px-4 py-2 rounded-full text-sm transition-colors"
                style={{
                  background: topic.id === t.id ? C.marigold : "transparent",
                  color: topic.id === t.id ? C.ink : C.mist,
                  border: `1px solid ${topic.id === t.id ? C.marigold : C.duskline}`,
                  fontWeight: topic.id === t.id ? 600 : 400,
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1" />

        <button
          onClick={onStart}
          className="mt-10 w-full rounded-full py-4 flex items-center justify-center gap-2 text-base font-semibold active:scale-[0.98] transition-transform"
          style={{ background: C.marigold, color: C.ink }}
        >
          <Mic size={19} />
          Start today's call
        </button>
        <p className="text-center text-[11px] mt-3" style={{ color: C.mist }}>
          Uses your microphone. You can type instead if you'd rather not talk.
        </p>
      </div>
    </div>
  );
}

function LanguagePicker() {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="text-xs px-3 py-1 rounded-full"
        style={{ color: C.mist, border: `1px solid ${C.duskline}` }}
      >
        मी बोलतो: Hindi ▾
      </button>
      {open && (
        <div
          className="absolute right-0 mt-2 w-40 rounded-xl overflow-hidden z-10 text-sm"
          style={{ background: C.dusk, border: `1px solid ${C.duskline}` }}
        >
          <div className="px-4 py-2.5 flex items-center justify-between" style={{ color: C.cream }}>
            Hindi <Check size={14} color={C.sprout} />
          </div>
          {["Tamil", "Telugu", "Marathi", "Bengali"].map((l) => (
            <div key={l} className="px-4 py-2.5 flex items-center justify-between" style={{ color: C.mist, opacity: 0.5 }}>
              {l} <span className="text-[10px]">soon</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------
   Call screen
------------------------------------------------------------------ */
function CallScreen({ topic, onEnd }) {
  const [avatarState, setAvatarState] = useState("thinking"); // idle | listening | thinking | speaking
  const [messages, setMessages] = useState([]); // {role:'user'|'aanya', text, hindi, tip}
  const [interim, setInterim] = useState("");
  const [duration, setDuration] = useState(0);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [typedMode, setTypedMode] = useState(false);
  const [typedText, setTypedText] = useState("");
  const [muted, setMuted] = useState(false);
  const startedRef = useRef(false);
  const timerRef = useRef(null);

  const lastAanya = [...messages].reverse().find((m) => m.role === "aanya");
  const lastUser = [...messages].reverse().find((m) => m.role === "user");

  useEffect(() => {
    timerRef.current = setInterval(() => setDuration((d) => d + 1), 1000);
    return () => clearInterval(timerRef.current);
  }, []);

  const handleAanyaReply = useCallback(
    async (history) => {
      setAvatarState("thinking");
      try {
        const system = `You are Aanya, a warm, encouraging conversation partner helping a Hindi-speaking learner practice spoken English on a video call. Rules:
- Reply in 1-3 short, natural sentences. Casual, friendly, like a supportive friend, never a lecture.
- Always end with a light follow-up question to keep the conversation going.
- If the learner's last message had a grammar or word-choice mistake, don't scold — naturally model the correct phrasing inside your own reply, and put a short, kind tip in the "tip" field (or null if nothing to note).
- In "hindi" give a short Hindi translation (Devanagari) of your reply's key sentence, to help comprehension.
- Respond with ONLY raw JSON, no markdown fences, in this exact shape: {"reply": string, "hindi": string, "tip": string|null}`;
        const res = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: "claude-sonnet-4-6",
            max_tokens: 1000,
            system,
            messages: history.map((m) => ({
              role: m.role === "aanya" ? "assistant" : "user",
              content: m.text,
            })),
          }),
        });
        const data = await res.json();
        const raw = (data.content || [])
          .filter((b) => b.type === "text")
          .map((b) => b.text)
          .join("")
          .trim()
          .replace(/^```json\s*|\s*```$/g, "");
        let parsed;
        try {
          parsed = JSON.parse(raw);
        } catch (e) {
          parsed = { reply: raw || "Sorry, can you say that again?", hindi: "", tip: null };
        }
        setMessages((m) => [...m, { role: "aanya", text: parsed.reply, hindi: parsed.hindi, tip: parsed.tip }]);
        setAvatarState("speaking");
        if (!muted) {
          speak(parsed.reply, { onEnd: () => setAvatarState("idle") });
        } else {
          setTimeout(() => setAvatarState("idle"), 600);
        }
      } catch (e) {
        setMessages((m) => [...m, { role: "aanya", text: "Sorry, I lost my train of thought — could you say that again?", hindi: "", tip: null }]);
        setAvatarState("idle");
      }
    },
    [muted]
  );

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    const opener = { role: "aanya", text: topic.opener, hindi: "", tip: null };
    setMessages([opener]);
    setAvatarState("speaking");
    if (!muted) speak(topic.opener, { onEnd: () => setAvatarState("idle") });
    else setTimeout(() => setAvatarState("idle"), 500);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onFinal = useCallback(
    (text) => {
      setInterim("");
      setMessages((m) => {
        const next = [...m, { role: "user", text }];
        handleAanyaReply(next);
        return next;
      });
    },
    [handleAanyaReply]
  );
  const onInterim = useCallback((text) => setInterim(text), []);

  const { supported, listening, start, stop } = useSpeechRecognition({ onFinal, onInterim });

  const toggleMic = () => {
    if (avatarState === "thinking" || avatarState === "speaking") return;
    if (listening) {
      stop();
      setAvatarState("idle");
    } else {
      setAvatarState("listening");
      start();
    }
  };

  const submitTyped = () => {
    const text = typedText.trim();
    if (!text) return;
    setTypedText("");
    onFinal(text);
  };

  return (
    <div className="min-h-screen w-full flex flex-col" style={{ background: `linear-gradient(180deg, ${C.ink} 0%, #171A2E 100%)` }}>
      <div className="mx-auto w-full max-w-md flex-1 flex flex-col px-5 pt-6 pb-6">
        {/* top bar */}
        <div className="flex items-center justify-between">
          <button onClick={() => onEnd(duration)} className="p-2 rounded-full" style={{ color: C.mist }} aria-label="End call">
            <X size={20} />
          </button>
          <div className="text-center">
            <div className="text-sm font-medium" style={{ color: C.cream }}>
              Aanya
            </div>
            <div className="text-[11px]" style={{ color: C.mist }}>
              {avatarState === "listening" ? "Listening…" : avatarState === "thinking" ? "Thinking…" : avatarState === "speaking" ? "Speaking…" : "Your turn"}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono" style={{ color: C.mist }}>
              {fmtTime(duration)}
            </span>
            <button onClick={() => setMuted((m) => !m)} className="p-1.5 rounded-full" style={{ color: C.mist }} aria-label="Toggle voice">
              {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
          </div>
        </div>

        {/* avatar */}
        <div className="flex-1 flex items-center justify-center">
          <Avatar state={avatarState} />
        </div>

        {/* captions */}
        {captionsOn && (
          <div className="rounded-2xl px-4 py-3 mb-3 min-h-[86px]" style={{ background: "rgba(27,30,51,0.85)", border: `1px solid ${C.duskline}`, backdropFilter: "blur(6px)" }}>
            {interim && (
              <p className="text-[13px] italic" style={{ color: C.mist }}>
                {interim}…
              </p>
            )}
            {!interim && lastUser && (
              <p className="text-[13px] mb-1.5" style={{ color: C.mist }}>
                <span style={{ color: C.sprout }}>You: </span>
                {lastUser.text}
              </p>
            )}
            {lastAanya && (
              <>
                <p className="text-[15px] leading-snug" style={{ color: C.cream, fontFamily: "'Fraunces', serif" }}>
                  {lastAanya.text}
                </p>
                {lastAanya.hindi && (
                  <p className="text-[12px] mt-1" style={{ color: C.mist, opacity: 0.85 }}>
                    {lastAanya.hindi}
                  </p>
                )}
                {lastAanya.tip && (
                  <p className="text-[11px] mt-2 px-2 py-1 rounded-full inline-block" style={{ background: C.marigoldDim, color: "#FFE3B0" }}>
                    💡 {lastAanya.tip}
                  </p>
                )}
              </>
            )}
            {!lastUser && !lastAanya && <p className="text-[13px]" style={{ color: C.mist }}>Say hello to get started…</p>}
          </div>
        )}

        {/* typed input row */}
        {typedMode && (
          <div className="flex items-center gap-2 mb-3">
            <input
              autoFocus
              value={typedText}
              onChange={(e) => setTypedText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && submitTyped()}
              placeholder="Type your reply…"
              className="flex-1 rounded-full px-4 py-2.5 text-sm outline-none"
              style={{ background: C.dusk, color: C.cream, border: `1px solid ${C.duskline}` }}
            />
            <button onClick={submitTyped} className="p-2.5 rounded-full" style={{ background: C.marigold, color: C.ink }} aria-label="Send">
              <Send size={16} />
            </button>
          </div>
        )}

        {/* controls */}
        <div className="flex items-center justify-center gap-5">
          <button
            onClick={() => setCaptionsOn((c) => !c)}
            className="w-11 h-11 rounded-full flex items-center justify-center text-[10px] font-semibold"
            style={{ background: captionsOn ? C.dusk : "transparent", color: captionsOn ? C.cream : C.mist, border: `1px solid ${C.duskline}` }}
            aria-label="Toggle captions"
          >
            CC
          </button>

          {supported ? (
            <button
              onClick={toggleMic}
              disabled={avatarState === "thinking" || avatarState === "speaking"}
              className="w-16 h-16 rounded-full flex items-center justify-center transition-transform active:scale-95 disabled:opacity-40"
              style={{ background: listening ? C.ember : C.marigold, color: C.ink }}
              aria-label="Talk"
            >
              {listening ? <MicOff size={26} /> : <Mic size={26} />}
            </button>
          ) : (
            <button
              onClick={() => setTypedMode(true)}
              className="w-16 h-16 rounded-full flex items-center justify-center"
              style={{ background: C.marigold, color: C.ink }}
              aria-label="Type"
            >
              <Keyboard size={24} />
            </button>
          )}

          <button
            onClick={() => setTypedMode((t) => !t)}
            className="w-11 h-11 rounded-full flex items-center justify-center"
            style={{ background: typedMode ? C.dusk : "transparent", color: C.mist, border: `1px solid ${C.duskline}` }}
            aria-label="Type instead"
          >
            <Keyboard size={18} />
          </button>
        </div>

        <button
          onClick={() => onEnd(duration)}
          className="mt-6 mx-auto flex items-center gap-2 text-sm px-5 py-2.5 rounded-full"
          style={{ color: C.ember, border: `1px solid ${C.ember}` }}
        >
          <PhoneOff size={15} /> End call
        </button>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------
   Summary screen
------------------------------------------------------------------ */
function SummaryScreen({ duration, streakData, onDone }) {
  const minutes = (duration / 60).toFixed(1);
  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center px-6" style={{ background: C.ink }}>
      <div className="w-full max-w-md text-center">
        <Avatar state="idle" />
        <h2 className="mt-6 text-3xl" style={{ color: C.cream, fontFamily: "'Fraunces', serif", fontWeight: 600 }}>
          Nicely done!
        </h2>
        <p className="mt-2 text-sm" style={{ color: C.mist }}>
          You practiced for {minutes} minutes today.
        </p>

        <div className="mt-8 grid grid-cols-2 gap-3">
          <div className="rounded-2xl py-5" style={{ background: C.dusk, border: `1px solid ${C.duskline}` }}>
            <div className="text-2xl font-semibold" style={{ color: C.marigold, fontFamily: "'Fraunces', serif" }}>
              {fmtTime(duration)}
            </div>
            <div className="text-[11px] mt-1" style={{ color: C.mist }}>
              time spent
            </div>
          </div>
          <div className="rounded-2xl py-5" style={{ background: C.dusk, border: `1px solid ${C.duskline}` }}>
            <div className="text-2xl font-semibold flex items-center justify-center gap-1.5" style={{ color: C.sprout, fontFamily: "'Fraunces', serif" }}>
              <Flame size={20} fill={C.sprout} /> {streakData.streak}
            </div>
            <div className="text-[11px] mt-1" style={{ color: C.mist }}>
              day streak
            </div>
          </div>
        </div>

        <button
          onClick={onDone}
          className="mt-10 w-full rounded-full py-4 text-base font-semibold"
          style={{ background: C.marigold, color: C.ink }}
        >
          Back home
        </button>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------
   Root App
------------------------------------------------------------------ */
export default function App() {
  const [screen, setScreen] = useState("home"); // home | call | summary
  const [topic, setTopic] = useState(TOPICS[0]);
  const [lastDuration, setLastDuration] = useState(0);
  const [streakData, setStreakData] = useState({ streak: 0, practicedDates: [], todayMinutes: 0 });

  useEffect(() => {
    (async () => {
      try {
        const res = await window.storage.get(STORAGE_KEY, false);
        if (res && res.value) {
          const parsed = JSON.parse(res.value);
          const today = todayStr();
          setStreakData({
            streak: parsed.streak || 0,
            practicedDates: parsed.practicedDates || [],
            todayMinutes: parsed.lastDate === today ? parsed.todayMinutes || 0 : 0,
          });
        }
      } catch (e) {
        /* no data yet */
      }
    })();
  }, []);

  const persistStreak = async (next) => {
    try {
      await window.storage.set(STORAGE_KEY, JSON.stringify(next), false);
    } catch (e) {
      /* ignore storage errors */
    }
  };

  const endCall = (duration) => {
    setLastDuration(duration || 0);
    if ((duration || 0) >= MIN_SESSION_SECONDS_TO_COUNT) {
      const today = todayStr();
      const yesterday = daysAgoStr(1);
      setStreakData((prev) => {
        const alreadyToday = prev.practicedDates.includes(today);
        const newStreak = alreadyToday ? prev.streak : prev.practicedDates.includes(yesterday) ? prev.streak + 1 : 1;
        const next = {
          streak: newStreak,
          practicedDates: alreadyToday ? prev.practicedDates : [...prev.practicedDates.slice(-13), today],
          todayMinutes: (prev.todayMinutes || 0) + duration / 60,
          lastDate: today,
        };
        persistStreak(next);
        return next;
      });
    }
    setScreen("summary");
  };

  return (
    <div style={{ fontFamily: "'Inter', sans-serif" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Fraunces:wght@500;600;700&family=Inter:wght@400;500;600&family=IBM+Plex+Mono:wght@500&display=swap');

        .orb-core {
          width: 78%;
          height: 78%;
          border-radius: 9999px;
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 0 60px rgba(242,163,61,0.35), inset -10px -14px 30px rgba(0,0,0,0.25);
        }
        .orb-idle { animation: breathe 4.2s ease-in-out infinite; }
        .orb-listening { animation: breathe 1.15s ease-in-out infinite; }
        .orb-thinking { animation: think 1.6s ease-in-out infinite; }
        .orb-speaking { animation: talk 0.42s ease-in-out infinite alternate; }

        @keyframes breathe {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.045); }
        }
        @keyframes think {
          0%, 100% { transform: scale(0.97) rotate(0deg); opacity: 0.85; }
          50% { transform: scale(1.01) rotate(3deg); opacity: 1; }
        }
        @keyframes talk {
          0% { transform: scale(1); }
          100% { transform: scale(1.06); }
        }

        .orb-ring {
          position: absolute;
          width: 78%;
          height: 78%;
          border-radius: 9999px;
          border: 1.5px solid rgba(242,163,61,0.55);
          animation: ripple 2.1s ease-out infinite;
        }
        @keyframes ripple {
          0% { transform: scale(1); opacity: 0.6; }
          100% { transform: scale(1.55); opacity: 0; }
        }

        .orb-face { display: flex; flex-direction: column; align-items: center; gap: 10px; }
        .orb-eye { width: 8px; height: 8px; border-radius: 9999px; background: rgba(15,18,32,0.75); display: inline-block; margin: 0 7px; }
        .orb-mouth { width: 22px; height: 4px; border-radius: 9999px; background: rgba(15,18,32,0.6); transition: height 0.15s ease; }
        .orb-mouth-talk { animation: mouth 0.3s ease-in-out infinite alternate; }
        @keyframes mouth {
          0% { height: 4px; width: 22px; }
          100% { height: 14px; width: 16px; border-radius: 40%; }
        }
      `}</style>

      {screen === "home" && (
        <HomeScreen streakData={streakData} topic={topic} setTopic={setTopic} onStart={() => setScreen("call")} />
      )}
      {screen === "call" && <CallScreen topic={topic} onEnd={endCall} />}
      {screen === "summary" && <SummaryScreen duration={lastDuration} streakData={streakData} onDone={() => setScreen("home")} />}
    </div>
  );
}
