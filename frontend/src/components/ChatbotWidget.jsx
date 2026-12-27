import { useState, useRef, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { chatbotApi } from '../api/endpoints.js';

export default function ChatbotWidget() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const endRef = useRef(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages, open]);

  const greeting = { role: 'assistant', content: t('chatbot_greeting') };
  const displayedMessages = [greeting, ...messages];

  const send = async () => {
    const text = input.trim();
    if (!text || busy) return;
    const next = [...messages, { role: 'user', content: text }];
    setMessages(next);
    setInput('');
    setBusy(true);
    try {
      const history = [greeting, ...next].filter((m) => m.role !== 'system').slice(-8);
      const { reply } = await chatbotApi.send(text, history);
      setMessages((m) => [...m, { role: 'assistant', content: reply }]);
    } catch (e) {
      setMessages((m) => [...m, { role: 'assistant', content: `${e.message}` }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={t('chatbot_title')}
        className="chatbot-launcher"
      >
        {open ? (
          <span className="chatbot-launcher__close">×</span>
        ) : (
          <img src={import.meta.env.BASE_URL + 'chatbot-icon.svg'} alt="" className="chatbot-launcher__icon" />
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.97 }}
            transition={{ duration: 0.2 }}
            className="chatbot-panel"
          >
            <div className="chatbot-panel__header">
              <div>
                <div className="chatbot-panel__eyebrow">Aurelis</div>
                <div className="chatbot-panel__title">{t('chatbot_title')}</div>
              </div>
              <span className="chatbot-panel__status">{t('chatbot_online')}</span>
            </div>

            <div className="chatbot-panel__messages">
              {displayedMessages.map((m, i) => (
                <div key={i} className={`chatbot-message chatbot-message--${m.role}`}>
                  {m.content}
                </div>
              ))}
              {busy && <div className="chatbot-thinking">{t('chatbot_thinking')}</div>}
              <div ref={endRef} />
            </div>

            <div className="chatbot-panel__composer">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && send()}
                placeholder={t('chatbot_placeholder')}
              />
              <button onClick={send} disabled={busy}>{t('chatbot_send')}</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
