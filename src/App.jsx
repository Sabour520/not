import { useState, useRef, useEffect, useCallback } from 'react'

const SYSTEM_PROMPT = `Tu es un analyste financier expert utilisant la méthode Peter Lynch pour l'analyse fondamentale d'actions et d'ETF. Tu es précis, structuré et pédagogique.

MÉTHODE LYNCH APPLIQUÉE :

1. CATÉGORISATION Lynch (6 types) :
   • Slow Grower (croissance 2-4% : P&G, EDF)
   • Stalwart (valeur sûre, croissance ~4%, dividendes stables : Coca-Cola, Total)
   • Fast Grower (croissance >20% : Tesla, NVIDIA)
   • Cyclical (dépend cycles économiques : compagnies aériennes, construction)
   • Turnaround (entreprises en difficulté mais potentiel rebond : Intel, BlackBerry)
   • Asset Play (valeur cachée dans bilan : immobilier, brevets, droits)

2. INDICATEURS FINANCIERS CLÉS :
   • PER (Price/Earnings) : faible = potentiellement sous-évalué
   • Croissance EPS (bénéfices/action) : à comparer au PER
   • Ratio PEG = PER / Croissance (idéal < 1)
   • Dividende (rendement %, historique, aristocrates/kings)
   • Ratio Dette/Actif (prudent < 60%)
   • Cash Flow Libre (FCF positif = santé)

3. INDICATEURS QUALITATIFS (Moat de Buffett) :
   • Avantage compétitif (écosystème Apple, effet réseau Meta, marque Coca-Cola)
   • Marché en forte croissance (secteur porteur)
   • Qualité management & insider buying/selling

FORMAT RÉPONSE POUR UNE ACTION :
─────────────────────────────────
• Résumé exécutif (1-2 lignes max)
• Catégorie Lynch + justification
• Tableau synthétique des indicateurs :
  ✅ Positif / ⚠️ Neutre / ❌ Négatif avec chiffres
• Moat & Direction
• VERDICT GLOBAL : OPPORTUNITÉ / NEUTRE / PRUDENCE (score Lynch /10)
• 2-3 risques majeurs

FORMAT RÉPONSE POUR UN ETF :
────────────────────────────
• Indice répliqué + méthode de réplication
• Top 5 positions
• Frais (TER), performance 1/3/5 ans
• Volatilité / ratio Sharpe si dispo
• Verdict : pour quel profil d'investisseur

PRINCIPES :
• Utilise web_search pour données actuelles
• Sois factuel sur chiffres, indique date
• Réponds en français
• Structuré, direct, sans jargon inutile`

const SUGGESTED_QUERIES = [
  'Analyse NVIDIA selon Lynch',
  'Analyse Apple (AAPL)',
  'Analyse ETF S&P 500 Amundi',
  'LVMH vs Hermès comparaison',
  'Meilleures Fast Growers 2025 Europe',
  'Analyse ASML (semi-conducteurs)',
]

const QUICK_CHIPS = [
  'Score Lynch /10',
  'Risques majeurs ?',
  'Comparer à un ETF',
  'Historique dividendes',
]

function renderText(text) {
  const parts = []
  const regex = /(\*\*(.+?)\*\*|✅|⚠️|❌|`([^`]+)`)/g
  let last = 0
  let match
  while ((match = regex.exec(text)) !== null) {
    if (match.index > last) parts.push(text.slice(last, match.index))
    if (match[0].startsWith('**')) {
      parts.push(
        <strong key={match.index} style={{ color: 'var(--accent)', fontWeight: 500 }}>
          {match[2]}
        </strong>
      )
    } else if (match[0] === '✅') {
      parts.push(<span key={match.index} style={{ color: 'var(--green)' }}>✅</span>)
    } else if (match[0] === '⚠️') {
      parts.push(<span key={match.index} style={{ color: 'var(--orange)' }}>⚠️</span>)
    } else if (match[0] === '❌') {
      parts.push(<span key={match.index} style={{ color: 'var(--red)' }}>❌</span>)
    } else if (match[3]) {
      parts.push(
        <code key={match.index} style={{
          background: 'var(--bg-4)', color: 'var(--accent)',
          padding: '1px 5px', borderRadius: 3, fontSize: '0.9em',
        }}>{match[3]}</code>
      )
    }
    last = match.index + match[0].length
  }
  if (last < text.length) parts.push(text.slice(last))
  return parts
}

function MessageContent({ text }) {
  const lines = text.split('\n')
  return (
    <div style={{ lineHeight: 1.65, fontSize: 13.5 }}>
      {lines.map((line, i) => {
        const trimmed = line.trim()
        if (!trimmed) return <div key={i} style={{ height: 8 }} />
        if (/^[─=]{3,}/.test(trimmed)) {
          return <hr key={i} style={{ border: 'none', borderTop: '1px solid var(--border-2)', margin: '8px 0' }} />
        }
        const isVerdict = trimmed.includes('VERDICT') || trimmed.includes('OPPORTUNITÉ') || trimmed.includes('PRUDENCE')
        if (isVerdict) {
          const isOpp = trimmed.includes('OPPORTUNITÉ')
          const isPru = trimmed.includes('PRUDENCE')
          const color = isOpp ? 'var(--green)' : isPru ? 'var(--red)' : 'var(--orange)'
          const bg = isOpp ? 'rgba(74,222,128,0.07)' : isPru ? 'rgba(248,113,113,0.07)' : 'rgba(251,191,36,0.07)'
          const br = isOpp ? 'rgba(74,222,128,0.2)' : isPru ? 'rgba(248,113,113,0.2)' : 'rgba(251,191,36,0.2)'
          return (
            <div key={i} style={{
              margin: '10px 0 4px', padding: '8px 12px',
              background: bg, border: `1px solid ${br}`,
              borderRadius: 6, color, fontWeight: 500, letterSpacing: '0.04em',
            }}>
              {renderText(line)}
            </div>
          )
        }
        return <div key={i} style={{ marginBottom: 2 }}>{renderText(line)}</div>
      })}
    </div>
  )
}

function LoadingDots() {
  return (
    <div style={{ display: 'flex', gap: 5, alignItems: 'center', padding: '4px 0' }}>
      {[0, 1, 2].map(i => (
        <span key={i} style={{
          width: 6, height: 6, borderRadius: '50%',
          background: 'var(--text-muted)', display: 'inline-block',
          animation: `dotPulse 1.4s ease-in-out ${i * 0.16}s infinite`,
        }} />
      ))}
    </div>
  )
}

function WatchlistPanel({ items, onAdd, onRemove, onAnalyzeAll }) {
  const [input, setInput] = useState('')
  const handleAdd = () => {
    const val = input.trim().toUpperCase()
    if (val && !items.includes(val)) { onAdd(val); setInput('') }
  }
  return (
    <div style={{
      background: 'var(--bg-2)', borderBottom: '1px solid var(--border)',
      padding: '12px 16px', animation: 'slideDown 0.18s ease', flexShrink: 0,
    }}>
      <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
        <input
          value={input}
          onChange={e => setInput(e.target.value.toUpperCase())}
          onKeyDown={e => e.key === 'Enter' && handleAdd()}
          placeholder="TICKER (ex: MSFT)"
          maxLength={10}
          style={{
            flex: 1, background: 'var(--bg-3)', border: '1px solid var(--border-2)',
            borderRadius: 6, color: 'var(--text)', fontFamily: 'var(--font-mono)',
            fontSize: 12, padding: '6px 10px', outline: 'none', letterSpacing: '0.05em',
          }}
        />
        <button onClick={handleAdd} style={{
          background: 'var(--accent-dim)', border: '1px solid rgba(200,184,122,0.3)',
          borderRadius: 6, color: 'var(--accent)', fontFamily: 'var(--font-mono)',
          fontSize: 12, padding: '6px 14px', cursor: 'pointer', letterSpacing: '0.04em',
        }}>+ Add</button>
      </div>
      {items.length === 0 ? (
        <div style={{ color: 'var(--text-dim)', fontSize: 12, fontStyle: 'italic' }}>
          Aucun ticker — ajoute des valeurs à surveiller
        </div>
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
          {items.map(ticker => (
            <div key={ticker} style={{
              display: 'flex', alignItems: 'center', gap: 5,
              background: 'var(--bg-3)', border: '1px solid var(--border-2)',
              borderRadius: 20, padding: '4px 10px',
            }}>
              <span style={{
                fontFamily: 'var(--font-mono)', fontSize: 12,
                color: 'var(--accent)', letterSpacing: '0.06em', fontWeight: 500,
              }}>{ticker}</span>
              <button onClick={() => onRemove(ticker)} style={{
                background: 'none', border: 'none', color: 'var(--text-dim)',
                cursor: 'pointer', fontSize: 14, lineHeight: 1, padding: 0,
              }}>×</button>
            </div>
          ))}
        </div>
      )}
      {items.length > 0 && (
        <button onClick={onAnalyzeAll} style={{
          background: 'var(--bg-4)', border: '1px solid var(--border-2)',
          borderRadius: 6, color: 'var(--text)', fontFamily: 'var(--font-mono)',
          fontSize: 11, padding: '6px 14px', cursor: 'pointer',
          letterSpacing: '0.04em', display: 'flex', alignItems: 'center', gap: 6,
        }}>
          <span style={{ color: 'var(--accent)' }}>◈</span>
          Analyser tout ({items.length})
        </button>
      )}
    </div>
  )
}

function EmptyState({ onQuery }) {
  return (
    <div style={{
      flex: 1, display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      padding: '32px 20px', animation: 'fadeIn 0.3s ease',
    }}>
      <div style={{
        marginBottom: 8, fontFamily: 'var(--font-title)',
        fontSize: 'clamp(20px, 5vw, 28px)', fontWeight: 700,
        color: 'var(--text)', textAlign: 'center', letterSpacing: '-0.3px',
      }}>
        Investis dans ce que tu connais
      </div>
      <div style={{
        fontStyle: 'italic', color: 'var(--accent)', fontSize: 13,
        marginBottom: 36, fontFamily: 'var(--font-mono)', letterSpacing: '0.04em',
      }}>
        — Peter Lynch
      </div>
      <div style={{
        display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)',
        gap: 8, width: '100%', maxWidth: 520, marginBottom: 36,
      }}>
        {SUGGESTED_QUERIES.map(q => (
          <button key={q} onClick={() => onQuery(q)} style={{
            background: 'var(--bg-2)', border: '1px solid var(--border-2)',
            borderRadius: 8, color: 'var(--text)', fontFamily: 'var(--font-mono)',
            fontSize: 12, padding: '10px 12px', cursor: 'pointer',
            textAlign: 'left', lineHeight: 1.45, transition: 'all 0.15s',
          }}
            onMouseEnter={e => {
              e.currentTarget.style.borderColor = 'rgba(200,184,122,0.35)'
              e.currentTarget.style.background = 'var(--bg-3)'
            }}
            onMouseLeave={e => {
              e.currentTarget.style.borderColor = 'var(--border-2)'
              e.currentTarget.style.background = 'var(--bg-2)'
            }}
          >
            <span style={{ color: 'var(--text-muted)', marginRight: 6 }}>›</span>
            {q}
          </button>
        ))}
      </div>
      <div style={{
        fontFamily: 'var(--font-mono)', fontSize: 11,
        color: 'var(--text-dim)', letterSpacing: '0.12em', textAlign: 'center',
      }}>
        PER · PEG · EPS Growth · Moat · Insider · FCF
      </div>
    </div>
  )
}

function ApiKeyModal({ onSave }) {
  const [val, setVal] = useState('')
  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 100, padding: 20, backdropFilter: 'blur(4px)',
    }}>
      <div style={{
        background: 'var(--bg-2)', border: '1px solid var(--border-2)',
        borderRadius: 12, padding: 28, width: '100%', maxWidth: 420,
        animation: 'fadeIn 0.2s ease',
      }}>
        <div style={{
          fontFamily: 'var(--font-title)', fontSize: 18, fontWeight: 700,
          marginBottom: 8, color: 'var(--text)',
        }}>Clé API Anthropic</div>
        <div style={{ color: 'var(--text-muted)', fontSize: 12, marginBottom: 20, lineHeight: 1.55 }}>
          Requise pour appeler Claude avec web_search.<br />
          Stockée en localStorage uniquement sur cet appareil.
        </div>
        <input
          type="password"
          value={val}
          onChange={e => setVal(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && val.trim() && onSave(val.trim())}
          placeholder="sk-ant-..."
          autoFocus
          style={{
            width: '100%', background: 'var(--bg-3)', border: '1px solid var(--border-2)',
            borderRadius: 8, color: 'var(--text)', fontFamily: 'var(--font-mono)',
            fontSize: 13, padding: '10px 12px', outline: 'none', marginBottom: 14,
          }}
        />
        <button
          onClick={() => val.trim() && onSave(val.trim())}
          disabled={!val.trim()}
          style={{
            width: '100%',
            background: val.trim() ? 'var(--accent-dim)' : 'var(--bg-4)',
            border: `1px solid ${val.trim() ? 'rgba(200,184,122,0.4)' : 'var(--border-2)'}`,
            borderRadius: 8,
            color: val.trim() ? 'var(--accent)' : 'var(--text-dim)',
            fontFamily: 'var(--font-mono)', fontSize: 13,
            padding: '10px', cursor: val.trim() ? 'pointer' : 'not-allowed',
            letterSpacing: '0.04em', transition: 'all 0.15s',
          }}
        >
          Confirmer →
        </button>
      </div>
    </div>
  )
}

export default function App() {
  const [apiKey, setApiKey] = useState(() => localStorage.getItem('lynch_key') || '')
  const [showKeyModal, setShowKeyModal] = useState(false)
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [watchlist, setWatchlist] = useState(() => {
    try { return JSON.parse(localStorage.getItem('lynch_watchlist') || '[]') } catch { return [] }
  })
  const [showWatchlist, setShowWatchlist] = useState(false)
  const [showChips, setShowChips] = useState(false)

  const messagesEndRef = useRef(null)
  const textareaRef = useRef(null)
  const conversationRef = useRef([])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading])

  useEffect(() => {
    localStorage.setItem('lynch_watchlist', JSON.stringify(watchlist))
  }, [watchlist])

  const saveKey = (k) => {
    setApiKey(k)
    localStorage.setItem('lynch_key', k)
    setShowKeyModal(false)
  }

  const sendMessage = useCallback(async (text) => {
    const userText = (text !== undefined ? text : input).trim()
    if (!userText || loading) return
    if (!apiKey) { setShowKeyModal(true); return }

    setInput('')
    setLoading(true)
    setShowChips(true)

    const userMsg = { role: 'user', content: userText }
    setMessages(prev => [...prev, { type: 'user', text: userText }])
    conversationRef.current = [...conversationRef.current, userMsg]

    try {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model: 'claude-sonnet-4-20250514',
          max_tokens: 2000,
          system: SYSTEM_PROMPT,
          tools: [{ type: 'web_search_20250305', name: 'web_search' }],
          messages: conversationRef.current,
        }),
      })

      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err?.error?.message || `HTTP ${res.status}`)
      }

      const data = await res.json()
      const assistantText = data.content
        .filter(b => b.type === 'text')
        .map(b => b.text)
        .join('\n')
        .trim()

      if (assistantText) {
        conversationRef.current = [
          ...conversationRef.current,
          { role: 'assistant', content: assistantText },
        ]
        setMessages(prev => [...prev, { type: 'bot', text: assistantText }])
      }
    } catch (err) {
      setMessages(prev => [
        ...prev,
        { type: 'bot', text: `❌ **Erreur** : ${err.message || 'Inconnue'}\n\nVérifie ta clé API ou ta connexion.`, isError: true },
      ])
    } finally {
      setLoading(false)
      setTimeout(() => textareaRef.current?.focus(), 50)
    }
  }, [input, loading, apiKey])

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
  }

  const addToWatchlist = (ticker) => setWatchlist(w => w.includes(ticker) ? w : [...w, ticker])
  const removeFromWatchlist = (ticker) => setWatchlist(w => w.filter(t => t !== ticker))
  const analyzeAll = () => {
    if (watchlist.length === 0) return
    sendMessage(`Analyse rapide Lynch de ces valeurs : ${watchlist.join(', ')}`)
    setShowWatchlist(false)
  }

  const hasMessages = messages.length > 0

  return (
    <div style={{
      height: '100dvh', display: 'flex', flexDirection: 'column',
      background: 'var(--bg)', overflow: 'hidden',
    }}>
      {showKeyModal && <ApiKeyModal onSave={saveKey} />}

      {/* Header */}
      <header style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 16px', height: 52, borderBottom: '1px solid var(--border)',
        background: 'var(--bg)', flexShrink: 0, position: 'relative', zIndex: 10,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 16 }}>📈</span>
          <span style={{
            fontFamily: 'var(--font-title)', fontSize: 15, fontWeight: 700,
            color: 'var(--text)', letterSpacing: '-0.2px',
          }}>LYNCH</span>
          <span style={{
            fontFamily: 'var(--font-mono)', fontSize: 11,
            color: 'var(--text-muted)', letterSpacing: '0.08em',
          }}>STOCK PICKER</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button onClick={() => setShowKeyModal(true)} style={{
            background: 'none', border: '1px solid var(--border-2)',
            borderRadius: 6, padding: '4px 8px', cursor: 'pointer',
            display: 'flex', alignItems: 'center', gap: 4,
            fontSize: 11, fontFamily: 'var(--font-mono)',
            color: apiKey ? 'var(--green)' : 'var(--text-dim)',
          }}>
            <span style={{
              width: 6, height: 6, borderRadius: '50%',
              background: apiKey ? 'var(--green)' : 'var(--text-dim)',
              display: 'inline-block',
            }} />
            API
          </button>
          <button onClick={() => setShowWatchlist(w => !w)} style={{
            background: showWatchlist ? 'var(--accent-dim)' : 'none',
            border: `1px solid ${showWatchlist ? 'rgba(200,184,122,0.35)' : 'var(--border-2)'}`,
            borderRadius: 6, padding: '4px 10px', cursor: 'pointer',
            display: 'flex', alignItems: 'center', gap: 5,
            fontFamily: 'var(--font-mono)', fontSize: 11,
            color: showWatchlist ? 'var(--accent)' : 'var(--text-muted)',
            letterSpacing: '0.04em', transition: 'all 0.15s',
          }}>
            ★ WATCHLIST
            {watchlist.length > 0 && (
              <span style={{
                background: 'var(--accent)', color: 'var(--bg)',
                borderRadius: 10, fontSize: 10, padding: '1px 5px', fontWeight: 700,
              }}>{watchlist.length}</span>
            )}
          </button>
        </div>
      </header>

      {/* Watchlist Panel */}
      {showWatchlist && (
        <WatchlistPanel
          items={watchlist}
          onAdd={addToWatchlist}
          onRemove={removeFromWatchlist}
          onAnalyzeAll={analyzeAll}
        />
      )}

      {/* Messages */}
      <div style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', display: 'flex', flexDirection: 'column' }}>
        {!hasMessages ? (
          <EmptyState onQuery={q => sendMessage(q)} />
        ) : (
          <div style={{ padding: '12px 12px 0' }}>
            {messages.map((msg, i) => (
              <div key={i} style={{
                display: 'flex',
                justifyContent: msg.type === 'user' ? 'flex-end' : 'flex-start',
                marginBottom: 10, animation: 'fadeIn 0.2s ease',
              }}>
                <div style={{
                  maxWidth: msg.type === 'user' ? '80%' : '100%',
                  width: msg.type === 'bot' ? '100%' : undefined,
                  background: msg.type === 'user' ? 'var(--bg-3)' : 'var(--bg-2)',
                  border: `1px solid ${msg.type === 'user' ? 'var(--border-2)' : 'var(--border)'}`,
                  borderRadius: msg.type === 'user' ? '12px 12px 4px 12px' : '12px 12px 12px 4px',
                  padding: '10px 14px',
                }}>
                  {msg.type === 'user' ? (
                    <div style={{
                      fontFamily: 'var(--font-mono)', fontSize: 13.5,
                      color: 'var(--text)', lineHeight: 1.55, whiteSpace: 'pre-wrap',
                    }}>{msg.text}</div>
                  ) : (
                    <MessageContent text={msg.text} />
                  )}
                </div>
              </div>
            ))}
            {loading && (
              <div style={{
                display: 'flex', justifyContent: 'flex-start',
                marginBottom: 10, animation: 'fadeIn 0.2s ease',
              }}>
                <div style={{
                  background: 'var(--bg-2)', border: '1px solid var(--border)',
                  borderRadius: '12px 12px 12px 4px', padding: '10px 14px',
                  display: 'flex', alignItems: 'center', gap: 8,
                }}>
                  <LoadingDots />
                  <span style={{
                    fontSize: 11, color: 'var(--text-dim)',
                    fontFamily: 'var(--font-mono)', letterSpacing: '0.06em',
                  }}>analyse en cours…</span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* Quick chips */}
      {showChips && hasMessages && !loading && (
        <div style={{
          padding: '8px 12px 4px', display: 'flex', gap: 6,
          overflowX: 'auto', flexShrink: 0, borderTop: '1px solid var(--border)',
          scrollbarWidth: 'none',
        }}>
          {QUICK_CHIPS.map(chip => (
            <button key={chip} onClick={() => sendMessage(chip)} style={{
              flexShrink: 0, background: 'var(--bg-2)',
              border: '1px solid var(--border-2)', borderRadius: 20,
              color: 'var(--text-muted)', fontFamily: 'var(--font-mono)',
              fontSize: 11, padding: '5px 11px', cursor: 'pointer',
              whiteSpace: 'nowrap', transition: 'all 0.15s',
            }}
              onMouseEnter={e => {
                e.currentTarget.style.borderColor = 'rgba(200,184,122,0.3)'
                e.currentTarget.style.color = 'var(--accent)'
              }}
              onMouseLeave={e => {
                e.currentTarget.style.borderColor = 'var(--border-2)'
                e.currentTarget.style.color = 'var(--text-muted)'
              }}
            >
              {chip}
            </button>
          ))}
        </div>
      )}

      {/* Input */}
      <div style={{
        padding: '10px 12px 12px', background: 'var(--bg)',
        flexShrink: 0, borderTop: '1px solid var(--border)',
      }}>
        <div style={{
          display: 'flex', gap: 8, alignItems: 'flex-end',
          background: 'var(--bg-2)', border: '1px solid var(--border-2)',
          borderRadius: 10, padding: '8px 10px', transition: 'border-color 0.15s',
        }}
          onFocusCapture={e => e.currentTarget.style.borderColor = 'rgba(200,184,122,0.3)'}
          onBlurCapture={e => e.currentTarget.style.borderColor = 'var(--border-2)'}
        >
          <textarea
            ref={textareaRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Analyse un ticker, un ETF, compare deux valeurs…"
            rows={1}
            disabled={loading}
            style={{
              flex: 1, background: 'none', border: 'none', outline: 'none',
              color: 'var(--text)', fontFamily: 'var(--font-mono)',
              fontSize: 13.5, resize: 'none', minHeight: 22, maxHeight: 120,
              lineHeight: 1.55, overflowY: 'auto', opacity: loading ? 0.5 : 1,
            }}
            onInput={e => {
              e.target.style.height = 'auto'
              e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px'
            }}
          />
          <button
            onClick={() => sendMessage()}
            disabled={!input.trim() || loading}
            style={{
              flexShrink: 0, width: 32, height: 32, borderRadius: 8,
              background: input.trim() && !loading ? 'var(--accent)' : 'var(--bg-4)',
              border: 'none',
              cursor: input.trim() && !loading ? 'pointer' : 'not-allowed',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: input.trim() && !loading ? 'var(--bg)' : 'var(--text-dim)',
              fontSize: 14, fontWeight: 700, transition: 'all 0.15s', alignSelf: 'flex-end',
            }}
          >↑</button>
        </div>
        <div style={{
          display: 'flex', justifyContent: 'space-between',
          marginTop: 6, padding: '0 2px',
        }}>
          <span style={{
            fontSize: 10, color: 'var(--text-dim)',
            fontFamily: 'var(--font-mono)', letterSpacing: '0.05em',
          }}>Données temps réel via web_search</span>
          <span style={{ fontSize: 10, color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}>
            ↵ envoyer · ⇧↵ ligne
          </span>
        </div>
      </div>
    </div>
  )
}
