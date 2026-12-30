import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { sendRsvp, ApiError } from "../lib/api.js";
import { initialValues, isVisible, peoplePayload, validate } from "./schema.js";

/**
 * Logica del form RSVP senza grafica ("headless").
 * Usala direttamente se vuoi costruire un form completamente su misura;
 * altrimenti usa <RsvpForm />, che la usa internamente.
 *
 * status: "idle" | "sending" | "sent" | "error" | "closed" | "not_configured"
 */
export default function useRsvpForm({ event, fields, messages, idPrefix = "rsvp", onSubmitted, onStatusChange }) {
  const [values, setValues] = useState(() => initialValues(fields));
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState("idle");
  const [updated, setUpdated] = useState(false);
  const honeypot = useRef("");

  const visible = useMemo(() => fields.filter((f) => isVisible(f, values)), [fields, values]);

  useEffect(() => { onStatusChange?.(status); }, [status]); // eslint-disable-line react-hooks/exhaustive-deps

  const setValue = useCallback((name, value) => {
    setValues((p) => ({ ...p, [name]: value }));
    setErrors((e) => (e[name] ? { ...e, [name]: undefined } : e));
  }, []);

  const submit = useCallback(async (e) => {
    e?.preventDefault?.();
    if (status === "sending") return false;
    const errs = validate(visible, values, messages);
    const keys = Object.keys(errs);
    setErrors(errs);
    if (keys.length) {
      // il campo "people" ha un errore per scheda: si va alla prima da completare
      const first = errs[keys[0]];
      document.getElementById(`${idPrefix}-${keys[0]}${typeof first === "object" ? `-${Object.keys(first)[0]}` : ""}`)?.focus();
      return false;
    }
    // invia solo i campi visibili (se "non partecipo", niente ospiti/allergeni/dieta)
    const payload = {};
    for (const f of visible) {
      const v = values[f.name];
      payload[f.name] = f.type === "people" ? peoplePayload(values, f) : f.type === "number" ? Number(v) : typeof v === "string" ? v.trim() : v;
    }
    if (!event) { setStatus("not_configured"); return false; }
    setStatus("sending");
    try {
      const res = await sendRsvp(event, { ...payload, website: honeypot.current });
      setUpdated(!!res.updated);
      setStatus("sent");
      onSubmitted?.(payload, res);
      return true;
    } catch (err) {
      if (err instanceof ApiError && err.code === "closed") setStatus("closed");
      else if (err instanceof ApiError && err.code === "validation") {
        const map = {};
        for (const k of Object.keys(err.body.fields || {})) map[k] = messages.errors.required;
        setErrors(map); setStatus("idle");
      } else setStatus("error");
      return false;
    }
  }, [event, idPrefix, messages, onSubmitted, status, values, visible]);

  const reset = useCallback(() => { setStatus("idle"); setErrors({}); }, []);

  return {
    values, errors, status, updated, visible, setValue, submit, reset,
    honeypotProps: { onChange: (e) => { honeypot.current = e.target.value; } },
  };
}
