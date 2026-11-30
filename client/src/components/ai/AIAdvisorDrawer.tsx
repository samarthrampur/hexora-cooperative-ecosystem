import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { useAIAdvisor } from '../../context/AIAdvisorContext';
import { api } from '../../services/api';
import { Bot, Send, Sparkles, X } from 'lucide-react';

interface ChatItem {
  sender: 'user' | 'advisor';
  text: string;
  mode?: 'llm' | 'data_advisor';
}

export const AIAdvisorDrawer: React.FC = () => {
  const { isOpen, workspaceContext, closeAdvisor } = useAIAdvisor();
  const { user, activeWorkspace } = useAuth();
  const { t, i18n } = useTranslation('common');

  const effectiveWorkspace =
    workspaceContext === 'GENERAL' ? activeWorkspace || 'LMS' : workspaceContext;
  const roleKey = user?.intendedRole || 'LEARNER';

  const [messages, setMessages] = useState<ChatItem[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const defaultPromptsRaw = t(`ai.quickPrompts.${roleKey}`, {
      returnObjects: true,
      defaultValue: [],
    });
    const defaultPrompts = Array.isArray(defaultPromptsRaw)
      ? (defaultPromptsRaw as string[])
      : [];

    if (messages.length === 0) {
      setMessages([{ sender: 'advisor', text: t('ai.welcome') }]);
    }
    if (suggestions.length === 0 && defaultPrompts.length > 0) {
      setSuggestions(defaultPrompts);
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAdvisor();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, roleKey, t, closeAdvisor]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  if (!isOpen) return null;

  const sendMessage = async (textToSend?: string) => {
    const content = (textToSend ?? input).trim();
    if (!content || loading) return;

    setMessages((prev) => [...prev, { sender: 'user', text: content }]);
    if (!textToSend) setInput('');
    setLoading(true);

    try {
      const lang = (i18n.resolvedLanguage || i18n.language || 'en').split('-')[0];
      const res = await api.post<{
        reply: string;
        suggestions?: string[];
        mode?: 'llm' | 'data_advisor';
      }>('/ai/chat', {
        message: content,
        workspace: effectiveWorkspace,
        language: lang,
      });

      setMessages((prev) => [
        ...prev,
        { sender: 'advisor', text: res.reply, mode: res.mode },
      ]);
      if (res.suggestions && res.suggestions.length > 0) {
        setSuggestions(res.suggestions);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        { sender: 'advisor', text: t('ai.error') },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('ai.title')}
      className="fixed inset-0 z-50 flex justify-end overflow-x-hidden"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity"
        onClick={closeAdvisor}
        aria-hidden="true"
      />

      {/* Drawer Panel */}
      <div className="relative w-full sm:max-w-md bg-white h-full shadow-2xl border-l border-slate-200 z-10 flex flex-col overflow-x-hidden">
        {/* Drawer Header */}
        <div className="px-4 py-4 bg-gradient-to-r from-slate-900 via-teal-950 to-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-teal-500/20 border border-teal-400/30 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5 text-teal-300" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold truncate">{t('ai.title')}</h2>
              <p className="text-[11px] text-teal-300 truncate">
                {t('ai.subtitle', { workspace: effectiveWorkspace })}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeAdvisor}
            aria-label={t('ai.close')}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50">
          {messages.map((msg, idx) => {
            const isUser = msg.sender === 'user';
            return (
              <div
                key={idx}
                className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line shadow-xs ${
                    isUser
                      ? 'bg-slate-900 text-white rounded-br-xs'
                      : 'bg-white text-slate-800 border border-slate-200 rounded-bl-xs'
                  }`}
                >
                  {!isUser && (
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="inline-flex items-center text-[10px] font-bold text-teal-700 uppercase">
                        <Bot className="w-3 h-3 mr-1" />
                        HEXORA AI
                      </span>
                      {msg.mode && (
                        <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                          {msg.mode === 'llm' ? t('ai.modeLlm') : t('ai.modeData')}
                        </span>
                      )}
                    </div>
                  )}
                  <p>{msg.text}</p>
                </div>
              </div>
            );
          })}

          {loading && (
            <div className="flex justify-start">
              <div className="bg-white border border-slate-200 rounded-2xl px-3.5 py-2.5 text-xs text-slate-500 flex items-center gap-2">
                <div className="w-3.5 h-3.5 border-2 border-teal-500 border-t-transparent rounded-full animate-spin" />
                <span>{t('ai.thinking')}</span>
              </div>
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>

        {/* Quick Prompts + Input */}
        <div className="p-3 border-t border-slate-200 bg-white space-y-2.5 shrink-0">
          {suggestions.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {suggestions.slice(0, 3).map((chip, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => sendMessage(chip)}
                  disabled={loading}
                  className="text-left px-2.5 py-1 rounded-full bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-[11px] font-semibold transition-colors disabled:opacity-50"
                >
                  {chip}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-end gap-2">
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={t('ai.placeholder')}
              className="flex-1 resize-none px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
            />
            <button
              type="button"
              onClick={() => sendMessage()}
              disabled={loading || !input.trim()}
              aria-label={t('ai.send')}
              className="p-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl shadow-sm transition-colors disabled:opacity-40 shrink-0"
            >
              <Send className="w-4 h-4 text-teal-400" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
