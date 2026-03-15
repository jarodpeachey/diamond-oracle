const { useState, useEffect, useCallback, useRef } = React;

// ─── Supabase Config ───────────────────────────────────────────────
const SUPABASE_URL = 'https://gzjisqvwogdhmntoijut.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_SjLynnuKLVdKZL3A_j88cQ_D94YgS0U';
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ─── SQL to run in Supabase Dashboard ─────────────────────────────
/*
CREATE TABLE mlb_predictions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz DEFAULT now(),
  predictor_name text NOT NULL,
  league text NOT NULL CHECK (league IN ('AL','NL')),
  hits_1 text, hits_2 text, hits_3 text,
  hr_1 text, hr_2 text, hr_3 text,
  rbi_1 text, rbi_2 text, rbi_3 text,
  avg_1 text, avg_2 text, avg_3 text,
  sb_1 text, sb_2 text, sb_3 text,
  wins_1 text, wins_2 text, wins_3 text,
  ks_1 text, ks_2 text, ks_3 text,
  era_1 text, era_2 text, era_3 text,
  mvp_1 text, mvp_2 text, mvp_3 text,
  cy_young_1 text, cy_young_2 text, cy_young_3 text,
  roty_1 text, roty_2 text, roty_3 text,
  team_record_leader text, team_record_wins integer, notes text
);
*/

// ─── Constants ────────────────────────────────────────────────────
const BATTING_STATS = [
  { key: 'hits',  label: 'Hits',         short: 'H',   icon: '🥊' },
  { key: 'hr',    label: 'Home Runs',    short: 'HR',  icon: '💣' },
  { key: 'rbi',   label: 'RBI',          short: 'RBI', icon: '🏃' },
  { key: 'avg',   label: 'Batting AVG',  short: 'AVG', icon: '📊' },
  { key: 'sb',    label: 'Stolen Bases', short: 'SB',  icon: '⚡' },
];
const PITCHING_STATS = [
  { key: 'wins',  label: 'Wins',         short: 'W',   icon: '🏆' },
  { key: 'ks',    label: 'Strikeouts',   short: 'K',   icon: '𝑲'  },
  { key: 'era',   label: 'ERA',          short: 'ERA', icon: '🎯' },
];
const AWARDS = [
  { key: 'mvp',       label: 'MVP',              short: 'MVP', icon: '🥇' },
  { key: 'cy_young',  label: 'Cy Young',         short: 'CY',  icon: '🏅' },
  { key: 'roty',      label: 'Rookie of Year',   short: 'ROY', icon: '⭐' },
];
const ALL_PICK_FIELDS = [...BATTING_STATS, ...PITCHING_STATS, ...AWARDS];
const MEDALS = ['🥇', '🥈', '🥉'];
const MEDAL_COLORS = ['#FFD700', '#C0C0C0', '#CD7F32'];

const EMPTY_LEAGUE_FORM = {
  hits_1:'', hits_2:'', hits_3:'',
  hr_1:'', hr_2:'', hr_3:'',
  rbi_1:'', rbi_2:'', rbi_3:'',
  avg_1:'', avg_2:'', avg_3:'',
  sb_1:'', sb_2:'', sb_3:'',
  wins_1:'', wins_2:'', wins_3:'',
  ks_1:'', ks_2:'', ks_3:'',
  era_1:'', era_2:'', era_3:'',
  mvp_1:'', mvp_2:'', mvp_3:'',
  cy_young_1:'', cy_young_2:'', cy_young_3:'',
  roty_1:'', roty_2:'', roty_3:'',
  team_record_leader:'', team_record_wins:'', notes:''
};

const EMPTY_FORM = {
  predictor_name: '',
  alId: null, nlId: null,
  al: { ...EMPTY_LEAGUE_FORM },
  nl: { ...EMPTY_LEAGUE_FORM },
};

function extractLeagueFields(entry) {
  if (!entry) return { ...EMPTY_LEAGUE_FORM };
  const { id, created_at, predictor_name, league, ...fields } = entry;
  return fields;
}

const hasLeaguePicks = (picks) =>
  ALL_PICK_FIELDS.some(s => (picks[s.key + '_1'] || '').trim());

function shortenName(name) {
  if (!name) return name;
  const parts = name.trim().split(/\s+/);
  if (parts.length < 2) return name;
  return parts[0][0] + '. ' + parts.slice(1).join(' ');
}

// ─── Autocomplete ──────────────────────────────────────────────────
const PITCHER_POS = new Set(['P', 'SP', 'RP', 'TWP']);

function posColor(pos) {
  if (PITCHER_POS.has(pos)) return '#FF4757';
  if (pos === 'C') return '#FFD700';
  if (['LF','CF','RF','OF'].includes(pos)) return '#4FC3F7';
  if (['1B','2B','3B','SS','DH'].includes(pos)) return '#4ADE80';
  return 'rgba(255,255,255,0.4)';
}

function PlayerAutocomplete({ value, onChange, placeholder, preferPitchers }) {
  const [query, setQuery] = useState(value || '');
  const [suggestions, setSuggestions] = useState([]);
  const [activeIdx, setActiveIdx] = useState(-1);
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);

  useEffect(() => { setQuery(value || ''); }, [value]);

  const handleChange = (e) => {
    const q = e.target.value;
    setQuery(q);
    onChange(q);
    if (q.length < 2) { setSuggestions([]); setOpen(false); return; }
    const ql = q.toLowerCase();
    let results = MLB_PLAYERS.filter(p => p.name.toLowerCase().includes(ql));
    results.sort((a, b) => {
      const aStarts = a.name.toLowerCase().startsWith(ql);
      const bStarts = b.name.toLowerCase().startsWith(ql);
      if (aStarts !== bStarts) return aStarts ? -1 : 1;
      const aMatch = preferPitchers ? PITCHER_POS.has(a.pos) : !PITCHER_POS.has(a.pos);
      const bMatch = preferPitchers ? PITCHER_POS.has(b.pos) : !PITCHER_POS.has(b.pos);
      if (aMatch !== bMatch) return aMatch ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    setSuggestions(results.slice(0, 8));
    setActiveIdx(-1);
    setOpen(results.length > 0);
  };

  const select = (player) => {
    setQuery(player.name);
    onChange(player.name);
    setSuggestions([]);
    setOpen(false);
  };

  const handleKeyDown = (e) => {
    if (!open) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActiveIdx(i => Math.min(i + 1, suggestions.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActiveIdx(i => Math.max(i - 1, -1)); }
    else if (e.key === 'Enter' && activeIdx >= 0) { e.preventDefault(); select(suggestions[activeIdx]); }
    else if (e.key === 'Escape') { setOpen(false); }
  };

  useEffect(() => {
    const handler = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  return (
    <div ref={wrapperRef} style={{position:'relative'}}>
      <input
        className="mlb-input" type="text" autoComplete="off"
        style={{width:'100%', padding:'7px 10px', fontSize:'0.82rem'}}
        placeholder={placeholder || 'Player name'}
        value={query}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onFocus={() => suggestions.length > 0 && setOpen(true)}
      />
      {open && (
        <div style={{
          position:'absolute', top:'calc(100% + 4px)', left:0, right:0, zIndex:300,
          background:'linear-gradient(145deg, #0F1628, #141C35)',
          border:'1px solid var(--mlb-border)', borderRadius:8,
          boxShadow:'0 8px 32px rgba(0,0,0,0.8)', overflow:'hidden', minWidth:220,
        }}>
          {suggestions.map((p, i) => (
            <div key={p.name} onMouseDown={() => select(p)} onMouseEnter={() => setActiveIdx(i)}
              style={{
                padding:'7px 12px', display:'flex', alignItems:'center',
                justifyContent:'space-between', cursor:'pointer',
                background: i === activeIdx ? 'rgba(79,195,247,0.1)' : 'transparent',
                borderBottom: i < suggestions.length - 1 ? '1px solid rgba(30,45,85,0.5)' : 'none',
                transition:'background 0.1s',
              }}>
              <span style={{fontSize:'0.84rem'}}>{p.name}</span>
              <span style={{
                fontSize:'0.62rem', fontFamily:'Barlow Condensed', fontWeight:700,
                letterSpacing:'0.1em', color: posColor(p.pos),
                background:'rgba(255,255,255,0.05)', padding:'1px 7px', borderRadius:4,
                flexShrink:0, marginLeft:8,
              }}>{p.pos}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Toast ─────────────────────────────────────────────────────────
function Toast({ message, type, onClose }) {
  useEffect(() => {
    const t = setTimeout(onClose, 3500);
    return () => clearTimeout(t);
  }, [onClose]);
  return (
    <div className={`toast ${type}`} style={{display:'flex',alignItems:'center',gap:'10px'}}>
      <span>{type === 'success' ? '✓' : '✕'}</span>
      <span>{message}</span>
    </div>
  );
}

// ─── Top Team Records ──────────────────────────────────────────────
function TopTeamRecords({ entries }) {
  const getTop3 = (league) =>
    [...entries]
      .filter(e => e.league === league && e.team_record_leader && e.team_record_wins)
      .sort((a, b) => Number(b.team_record_wins) - Number(a.team_record_wins))
      .slice(0, 3);

  const alTop3 = getTop3('AL');
  const nlTop3 = getTop3('NL');
  if (!alTop3.length && !nlTop3.length) return null;

  const LeagueCol = ({ label, accentColor, top3 }) => (
    <div style={{
      background:'linear-gradient(145deg, var(--mlb-card), rgba(20,28,53,0.95))',
      border:`1px solid ${accentColor}30`, borderRadius:10, padding:'14px 16px',
    }}>
      <div style={{fontFamily:'Oswald', fontSize:'0.72rem', letterSpacing:'0.2em',
        textTransform:'uppercase', color:accentColor,
        borderBottom:`1px solid ${accentColor}25`, paddingBottom:8, marginBottom:12}}>
        {label}
      </div>
      {top3.length === 0 ? (
        <div style={{fontSize:'0.78rem', color:'rgba(255,255,255,0.25)', textAlign:'center', padding:'12px 0'}}>
          No team predictions yet
        </div>
      ) : top3.map((entry, i) => (
        <div key={entry.id} style={{
          display:'flex', alignItems:'center', gap:10, padding:'8px 0',
          borderBottom: i < top3.length - 1 ? '1px solid rgba(30,45,85,0.5)' : 'none',
        }}>
          <span style={{fontSize:'1.1rem', width:24, textAlign:'center', flexShrink:0}}>{MEDALS[i]}</span>
          <div style={{flex:1, minWidth:0}}>
            <div style={{fontFamily:'Oswald', fontSize:'0.95rem', fontWeight:600,
              whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis'}}>
              {entry.team_record_leader}
            </div>
            <div style={{fontSize:'0.63rem', color:'rgba(255,255,255,0.35)',
              fontFamily:'Barlow Condensed', letterSpacing:'0.05em', marginTop:1}}>
              by {entry.predictor_name}
            </div>
          </div>
          <div style={{fontFamily:'Oswald', fontSize:'1.25rem', fontWeight:700,
            color:accentColor, flexShrink:0}}>
            {entry.team_record_wins}W
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div style={{marginBottom:24}}>
      <div style={{fontFamily:'Oswald', letterSpacing:'0.15em', textTransform:'uppercase',
        fontSize:'0.78rem', color:'rgba(255,255,255,0.45)', marginBottom:10,
        display:'flex', alignItems:'center', gap:8}}>
        🏟️ Top Team Records
      </div>
      <div className="top-records-grid">
        <LeagueCol label="🔵 American League" accentColor="#4FC3F7" top3={alTop3}/>
        <LeagueCol label="🔴 National League" accentColor="#FF4757" top3={nlTop3}/>
      </div>
    </div>
  );
}

// ─── Stat Group (card display) ─────────────────────────────────────
function StatGroup({ title, stats, entry }) {
  const hasAny = stats.some(s =>
    entry[s.key + '_1'] || entry[s.key + '_2'] || entry[s.key + '_3']
  );
  if (!hasAny) return null;
  return (
    <div style={{marginBottom:14}}>
      <div className="form-section-title" style={{marginBottom:8}}>{title}</div>
      {stats.map(s => {
        const vals = [1,2,3].map(r => entry[s.key + '_' + r]);
        if (!vals[0] && !vals[1] && !vals[2]) return null;
        return (
          <div key={s.key} className="stat-group-row">
            <div className="stat-group-label">
              {s.icon} <span className="label-full">{s.label}</span><span className="label-short">{s.short}</span>
            </div>
            <div className="stat-group-picks">
              {vals.map((v, i) => (
                <div key={i} style={{display:'flex', alignItems:'center', gap:4, fontSize:'0.85rem',
                  opacity: v ? 1 : 0.15}}>
                  <span style={{fontSize:'0.72rem', color: MEDAL_COLORS[i], flexShrink:0}}>{MEDALS[i]}</span>
                  <span className="label-full" style={{overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap'}}>{v || '—'}</span>
                  <span className="label-short" style={{overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap'}}>{v ? shortenName(v) : '—'}</span>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ─── Prediction Card ───────────────────────────────────────────────
function PredictionCard({ name, alEntry, nlEntry, onEdit, onDelete }) {
  const [open, setOpen] = useState(false);
  const [activeLeague, setActiveLeague] = useState(alEntry ? 'AL' : 'NL');
  const entry = activeLeague === 'AL' ? alEntry : nlEntry;
  const date = new Date((alEntry || nlEntry).created_at).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric'
  });

  const LeagueEntryContent = ({ e }) => e ? (
    <>
      <StatGroup title="⚾ Batting" stats={BATTING_STATS} entry={e}/>
      <StatGroup title="🎳 Pitching" stats={PITCHING_STATS} entry={e}/>
      <StatGroup title="🏆 Awards" stats={AWARDS} entry={e}/>
      {(e.team_record_leader || e.team_record_wins) && (
        <div style={{marginBottom: e.notes ? 14 : 0}}>
          <div className="form-section-title" style={{marginBottom:8}}>📋 Team Record</div>
          <div style={{display:'flex', gap:10, flexWrap:'wrap'}}>
            {e.team_record_leader && (
              <div className="stat-item" style={{flex:1, minWidth:120}}>
                <div className="stat-label">🏟️ Best Record Team</div>
                <div className="stat-value">{e.team_record_leader}</div>
              </div>
            )}
            {e.team_record_wins && (
              <div className="stat-item" style={{flex:'0 0 auto'}}>
                <div className="stat-label">📈 Predicted Wins</div>
                <div className="stat-value">{e.team_record_wins}</div>
              </div>
            )}
          </div>
        </div>
      )}
      {e.notes && (
        <div style={{marginTop:12, padding:'10px 14px', background:'rgba(255,255,255,0.03)',
          border:'1px solid rgba(255,255,255,0.08)', borderRadius:8}}>
          <div className="stat-label" style={{marginBottom:4}}>💬 Notes</div>
          <div style={{fontSize:'0.85rem', color:'rgba(255,255,255,0.65)', lineHeight:1.5}}>{e.notes}</div>
        </div>
      )}
    </>
  ) : (
    <div style={{textAlign:'center', padding:'28px 0', color:'rgba(255,255,255,0.25)',
      fontFamily:'Barlow Condensed', letterSpacing:'0.12em', fontSize:'0.82rem'}}>
      No {activeLeague} picks submitted
    </div>
  );

  return (
    <div className="prediction-card mb-3" style={{'--card-top':'linear-gradient(90deg,#002D72,#4FC3F7,#D50032)'}}>
      <div className="p-4 cursor-pointer select-none"
        onClick={() => setOpen(o => !o)}
        style={{display:'flex',alignItems:'center',justifyContent:'space-between'}}>
        <div style={{display:'flex',alignItems:'center',gap:'14px',minWidth:0,flex:1}}>
          <div style={{
            width:42, height:42, borderRadius:'50%',
            background:'linear-gradient(135deg,#002D72 0%,#4FC3F7 50%,#D50032 100%)',
            display:'flex', alignItems:'center', justifyContent:'center',
            fontSize:'1.2rem', flexShrink:0,
            boxShadow:'0 0 14px rgba(79,195,247,0.25)',
          }}>⚾</div>
          <div style={{minWidth:0}}>
            <div className="card-name" style={{fontFamily:'Oswald', fontSize:'1.1rem', fontWeight:600}}>{name}</div>
            <div style={{display:'flex',alignItems:'center',gap:'8px',marginTop:2}}>
              {alEntry && <span className="league-badge-al" style={{fontSize:'0.6rem', padding:'2px 8px',
                borderRadius:'20px', fontFamily:'Barlow Condensed', fontWeight:700,
                letterSpacing:'0.12em', textTransform:'uppercase'}}>AL</span>}
              {nlEntry && <span className="league-badge-nl" style={{fontSize:'0.6rem', padding:'2px 8px',
                borderRadius:'20px', fontFamily:'Barlow Condensed', fontWeight:700,
                letterSpacing:'0.12em', textTransform:'uppercase'}}>NL</span>}
              <span style={{fontSize:'0.65rem', color:'rgba(255,255,255,0.35)'}}>{date}</span>
            </div>
          </div>
        </div>
        <div style={{display:'flex', alignItems:'center', gap:'8px'}}>
          <button className="btn-secondary" style={{padding:'5px 14px', fontSize:'0.72rem'}}
            onClick={e => { e.stopPropagation(); onEdit(alEntry || nlEntry); }}>✏ Edit</button>
          <button className="btn-ghost"
            style={{padding:'5px 10px', fontSize:'0.72rem', color:'rgba(255,80,80,0.7)'}}
            onClick={e => { e.stopPropagation(); onDelete(alEntry?.id, nlEntry?.id); }}>✕</button>
          <svg className={`expand-arrow ${open ? 'open' : ''}`} width="18" height="18"
            viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="2">
            <polyline points="6 9 12 15 18 9"/>
          </svg>
        </div>
      </div>

      <div className={`card-content ${open ? 'open' : ''}`}>
        <div style={{padding:'0 16px 16px'}}>
          <div className="mlb-divider" style={{marginBottom:12}}/>
          {/* AL / NL tab switcher */}
          <div style={{display:'flex', gap:8, marginBottom:16}}>
            {[{id:'AL', color:'#4FC3F7', e:alEntry}, {id:'NL', color:'#FF4757', e:nlEntry}].map(({id, color, e}) => (
              <button key={id}
                onClick={ev => { ev.stopPropagation(); setActiveLeague(id); }}
                style={{
                  padding:'7px 20px', borderRadius:8, fontFamily:'Oswald', fontWeight:600,
                  letterSpacing:'0.1em', fontSize:'0.82rem', cursor:'pointer', transition:'all 0.2s',
                  background: activeLeague === id
                    ? `linear-gradient(135deg,rgba(${id==='AL'?'0,45,114':'213,0,50'},0.45),transparent)`
                    : 'transparent',
                  border: activeLeague === id ? `2px solid ${color}` : '1px solid rgba(255,255,255,0.1)',
                  color: activeLeague === id ? color : 'rgba(255,255,255,0.35)',
                  opacity: e ? 1 : 0.4,
                }}>
                {id === 'AL' ? '🔵 American League' : '🔴 National League'}
              </button>
            ))}
          </div>
          <LeagueEntryContent e={entry}/>
        </div>
      </div>
    </div>
  );
}

// ─── Stat Row (inside form) ────────────────────────────────────────
function StatPickRow({ stat, picks, onChange, preferPitchers }) {
  const set = (rank, val) => onChange(stat.key + '_' + rank, val);
  return (
    <div className="stat-pick-row">
      <div className="stat-pick-label">
        {stat.icon} <span className="label-full">{stat.label}</span><span className="label-short">{stat.short}</span>
      </div>
      <div className="stat-pick-inputs">
        {[1,2,3].map(rank => (
          <div key={rank} style={{display:'flex', alignItems:'center', gap:5}}>
            <span style={{fontSize:'0.8rem', flexShrink:0, color: MEDAL_COLORS[rank-1]}}>{MEDALS[rank-1]}</span>
            <div style={{flex:1}}>
              <PlayerAutocomplete
                value={picks[stat.key + '_' + rank]}
                onChange={val => set(rank, val)}
                placeholder="Player…"
                preferPitchers={preferPitchers}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── League Picks Section (inside form) ───────────────────────────
function LeaguePicksSection({ league, picks, onChange }) {
  const isAL = league === 'AL';
  const accentColor = isAL ? '#4FC3F7' : '#FF4757';
  const set = (key, val) => onChange({ ...picks, [key]: val });
  const filled = hasLeaguePicks(picks);

  return (
    <div style={{
      border:`1px solid ${filled ? accentColor + '50' : 'rgba(255,255,255,0.08)'}`,
      borderRadius:10, padding:16, marginBottom:20,
      background: isAL ? 'rgba(0,45,114,0.07)' : 'rgba(213,0,50,0.05)',
      transition:'border-color 0.3s',
    }}>
      <div style={{display:'flex', alignItems:'center', gap:10, marginBottom:14}}>
        <div style={{
          width:30, height:30, borderRadius:'50%', flexShrink:0,
          background: isAL ? 'linear-gradient(135deg,#002D72,#4FC3F7)' : 'linear-gradient(135deg,#D50032,#FF8C00)',
          display:'flex', alignItems:'center', justifyContent:'center',
          fontFamily:'Oswald', fontWeight:700, fontSize:'0.75rem',
        }}>{league}</div>
        <div style={{fontFamily:'Oswald', fontSize:'0.88rem', fontWeight:600,
          letterSpacing:'0.1em', textTransform:'uppercase', color:accentColor}}>
          {isAL ? 'American League Picks' : 'National League Picks'}
        </div>
        {filled && (
          <div style={{marginLeft:'auto', fontSize:'0.7rem', color:accentColor,
            fontFamily:'Barlow Condensed', letterSpacing:'0.08em'}}>✓ picks added</div>
        )}
      </div>

      {/* Column header */}
      <div className="stat-col-header" style={{borderBottom:`1px solid ${accentColor}20`}}>
        <div className="stat-col-header-spacer"/>
        <div className="stat-col-header-labels">
          {MEDALS.map((m, i) => (
            <div key={i} style={{fontSize:'0.65rem', fontFamily:'Barlow Condensed', letterSpacing:'0.12em',
              textTransform:'uppercase', color: MEDAL_COLORS[i], textAlign:'center'}}>
              {m} {i === 0 ? '1st' : i === 1 ? '2nd' : '3rd'} Place
            </div>
          ))}
        </div>
      </div>

      {/* Batting */}
      <div style={{marginBottom:14}}>
        <div className="form-section-title" style={{marginTop:10, marginBottom:2}}>⚾ Batting Leaders</div>
        {BATTING_STATS.map(s => (
          <StatPickRow key={s.key} stat={s} picks={picks} onChange={set} preferPitchers={false}/>
        ))}
      </div>

      {/* Pitching */}
      <div style={{marginBottom:14}}>
        <div className="form-section-title" style={{marginBottom:2}}>🎳 Pitching Leaders</div>
        {PITCHING_STATS.map(s => (
          <StatPickRow key={s.key} stat={s} picks={picks} onChange={set} preferPitchers={true}/>
        ))}
      </div>

      {/* Awards */}
      <div style={{marginBottom:14}}>
        <div className="form-section-title" style={{marginBottom:2}}>🏆 Awards</div>
        {AWARDS.map(s => (
          <StatPickRow key={s.key} stat={s} picks={picks} onChange={set} preferPitchers={false}/>
        ))}
      </div>

      {/* Team Record */}
      <div style={{marginBottom:14}}>
        <div className="form-section-title" style={{marginBottom:8}}>📋 Best Team Record</div>
        <div className="form-grid-2">
          <div>
            <label>🏟️ Team Name</label>
            <input className="mlb-input" type="text"
              style={{width:'100%', padding:'8px 12px', fontSize:'0.85rem'}}
              placeholder="e.g. New York Yankees"
              value={picks.team_record_leader}
              onChange={e => set('team_record_leader', e.target.value)}/>
          </div>
          <div>
            <label>📈 Predicted Wins</label>
            <input className="mlb-input" type="number"
              style={{width:'100%', padding:'8px 12px', fontSize:'0.85rem'}}
              placeholder="e.g. 100" min={0} max={162}
              value={picks.team_record_wins}
              onChange={e => set('team_record_wins', e.target.value)}/>
          </div>
        </div>
      </div>

      {/* Notes */}
      <div>
        <div className="form-section-title" style={{marginBottom:8}}>💬 Notes</div>
        <textarea className="mlb-input"
          style={{width:'100%', padding:'9px 12px', fontSize:'0.85rem', resize:'vertical', minHeight:60}}
          placeholder="Any extra thoughts or comments…"
          value={picks.notes}
          onChange={e => set('notes', e.target.value)}/>
      </div>
    </div>
  );
}

// ─── Prediction Form ───────────────────────────────────────────────
function PredictionForm({ initial, onSave, onCancel, mode }) {
  const [form, setForm] = useState(initial || EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const alFilled = hasLeaguePicks(form.al);
  const nlFilled = hasLeaguePicks(form.nl);
  const canSubmit = form.predictor_name.trim() && alFilled && nlFilled;

  const handleSave = async () => {
    if (!form.predictor_name.trim()) { setError('Please enter your name'); return; }
    if (!alFilled) { setError('Please add at least one American League prediction'); return; }
    if (!nlFilled) { setError('Please add at least one National League prediction'); return; }
    setSaving(true); setError('');
    try { await onSave(form); }
    catch(e) { setError(e.message); }
    finally { setSaving(false); }
  };

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onCancel()}>
      <div className="modal-box" style={{width:'100%', maxWidth:900, margin:'0 16px'}}>
        <div className="modal-header" style={{
          borderBottom:'1px solid var(--mlb-border)',
          background:'linear-gradient(135deg, rgba(0,45,114,0.5), rgba(10,26,61,0.9), rgba(213,0,50,0.3))',
          borderRadius:'16px 16px 0 0',
        }}>
          <div style={{display:'flex', alignItems:'center', justifyContent:'space-between'}}>
            <div>
              <h2 style={{fontFamily:'Oswald', fontSize:'1.4rem', fontWeight:700, letterSpacing:'0.05em'}}>
                {mode === 'create' ? '⚾ New Prediction' : '✏️ Edit Prediction'}
              </h2>
              <p style={{fontSize:'0.75rem', color:'rgba(255,255,255,0.4)', marginTop:2}}>
                {mode === 'create' ? 'Lock in your 1st / 2nd / 3rd picks for both leagues' : 'Update your picks'}
              </p>
            </div>
            <button className="btn-ghost" onClick={onCancel} style={{padding:'6px 12px'}}>✕</button>
          </div>
        </div>

        <div className="modal-body">
          {/* Name */}
          <div style={{marginBottom:16}}>
            <label>Your Name *</label>
            <input className="mlb-input" type="text"
              style={{width:'100%', padding:'9px 12px', fontSize:'0.9rem'}}
              placeholder="Enter your name" value={form.predictor_name}
              onChange={e => setForm(f => ({...f, predictor_name: e.target.value}))}/>
          </div>

          {/* Progress */}
          <div style={{display:'flex', gap:8, marginBottom:20, padding:'10px 14px', borderRadius:8,
            background:'rgba(255,255,255,0.03)', border:'1px solid rgba(255,255,255,0.07)'}}>
            {[{label:'AL picks', filled:alFilled, color:'#4FC3F7'}, {label:'NL picks', filled:nlFilled, color:'#FF4757'}]
              .map(({label, filled, color}) => (
              <div key={label} style={{display:'flex', alignItems:'center', gap:6, flex:1}}>
                <div style={{
                  width:16, height:16, borderRadius:'50%', flexShrink:0,
                  background: filled ? color : 'rgba(255,255,255,0.08)',
                  border:`2px solid ${filled ? color : 'rgba(255,255,255,0.15)'}`,
                  display:'flex', alignItems:'center', justifyContent:'center',
                  fontSize:'0.55rem', fontWeight:700, transition:'all 0.2s',
                }}>{filled ? '✓' : ''}</div>
                <span style={{fontSize:'0.72rem', fontFamily:'Barlow Condensed', letterSpacing:'0.08em',
                  color: filled ? color : 'rgba(255,255,255,0.35)', transition:'color 0.2s'}}>
                  {label} {filled ? 'added' : 'required'}
                </span>
              </div>
            ))}
          </div>

          <LeaguePicksSection league="AL" picks={form.al}
            onChange={al => setForm(f => ({...f, al}))}/>
          <LeaguePicksSection league="NL" picks={form.nl}
            onChange={nl => setForm(f => ({...f, nl}))}/>

          {error && (
            <div style={{padding:'10px 14px', borderRadius:8, marginBottom:12,
              background:'rgba(255,71,87,0.1)', border:'1px solid rgba(255,71,87,0.4)',
              color:'#FF4757', fontSize:'0.82rem'}}>⚠ {error}</div>
          )}

          <div style={{display:'flex', gap:10, justifyContent:'flex-end'}}>
            <button className="btn-ghost" onClick={onCancel} style={{padding:'10px 20px', fontSize:'0.82rem'}}>
              Cancel
            </button>
            <button className="btn-primary"
              style={{padding:'10px 28px', fontSize:'0.82rem',
                opacity: canSubmit ? 1 : 0.45, cursor: canSubmit ? 'pointer' : 'not-allowed'}}
              onClick={handleSave} disabled={saving || !canSubmit}>
              {saving ? '⏳ Saving…' : (mode === 'create' ? '⚾ Submit Picks' : '✓ Update Picks')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Setup Banner ──────────────────────────────────────────────────
function SetupBanner() {
  const [show, setShow] = useState(true);
  if (!show) return null;
  return (
    <div style={{background:'linear-gradient(135deg, rgba(255,215,0,0.1), rgba(255,140,0,0.05))',
      border:'1px solid rgba(255,215,0,0.3)', borderRadius:10,
      padding:'14px 18px', marginBottom:20, display:'flex', gap:14, alignItems:'flex-start'}}>
      <span style={{fontSize:'1.2rem', flexShrink:0}}>⚙️</span>
      <div style={{flex:1}}>
        <div style={{fontFamily:'Oswald', fontSize:'0.9rem', letterSpacing:'0.05em', color:'#FFD700', marginBottom:4}}>
          SUPABASE SETUP REQUIRED
        </div>
        <div style={{fontSize:'0.78rem', color:'rgba(255,255,255,0.6)', lineHeight:1.6}}>
          1. Create a Supabase project at <strong style={{color:'#4FC3F7'}}>supabase.com</strong><br/>
          2. Run the SQL in the code comments to create the <code style={{color:'#4FC3F7'}}>mlb_predictions</code> table<br/>
          3. Replace <code>SUPABASE_URL</code> and <code>SUPABASE_ANON_KEY</code> at the top of index.js<br/>
          4. Enable Row Level Security as needed
        </div>
      </div>
      <button className="btn-ghost" onClick={() => setShow(false)} style={{padding:'4px 10px', fontSize:'0.7rem', flexShrink:0}}>✕</button>
    </div>
  );
}

// ─── Main App ──────────────────────────────────────────────────────
function App() {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editEntry, setEditEntry] = useState(null);
  const [toast, setToast] = useState(null);
  const [search, setSearch] = useState('');
  const [isDemo, setIsDemo] = useState(false);

  const showToast = (message, type = 'success') => setToast({ message, type });

  const loadEntries = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('mlb_predictions').select('*').order('created_at', { ascending: false });
      if (error) throw error;
      setEntries(data || []);
    } catch(e) {
      console.warn('Supabase not configured, using demo data:', e.message);
      setIsDemo(true);
      setEntries([
        {
          id:'demo1', created_at: new Date().toISOString(),
          predictor_name:'Mike Trout Fan', league:'AL',
          hits_1:'Rafael Devers', hits_2:'Bobby Witt Jr.', hits_3:'Jose Altuve',
          hr_1:'Aaron Judge', hr_2:'Yordan Alvarez', hr_3:'Cal Raleigh',
          rbi_1:'Aaron Judge', rbi_2:'Yordan Alvarez', rbi_3:'Rafael Devers',
          avg_1:'Luis Arraez', avg_2:'Jose Altuve', avg_3:'Bobby Witt Jr.',
          sb_1:'Bobby Witt Jr.', sb_2:'Julio Rodriguez', sb_3:'Jose Altuve',
          wins_1:'Gerrit Cole', wins_2:'Dylan Cease', wins_3:'Shane Bieber',
          ks_1:'Gerrit Cole', ks_2:'Dylan Cease', ks_3:'Logan Gilbert',
          era_1:'Dylan Cease', era_2:'Pablo Lopez', era_3:'Gerrit Cole',
          mvp_1:'Aaron Judge', mvp_2:'Yordan Alvarez', mvp_3:'Bobby Witt Jr.',
          cy_young_1:'Gerrit Cole', cy_young_2:'Dylan Cease', cy_young_3:'Shane Bieber',
          roty_1:'Jackson Holliday', roty_2:'Junior Caminero', roty_3:'',
          team_record_leader:'New York Yankees', team_record_wins:100,
          notes:'Yankees dominate the AL East again. Judge MVP no question.'
        },
        {
          id:'demo1nl', created_at: new Date().toISOString(),
          predictor_name:'Mike Trout Fan', league:'NL',
          hits_1:'Freddie Freeman', hits_2:'Trea Turner', hits_3:'Manny Machado',
          hr_1:'Pete Alonso', hr_2:'Matt Olson', hr_3:'Kyle Schwarber',
          rbi_1:'Pete Alonso', rbi_2:'Matt Olson', rbi_3:'Freddie Freeman',
          avg_1:'Luis Arraez', avg_2:'Freddie Freeman', avg_3:'Trea Turner',
          sb_1:'Elly De La Cruz', sb_2:'Ronald Acuna Jr.', sb_3:'Trea Turner',
          wins_1:'Zack Wheeler', wins_2:'Spencer Strider', wins_3:'Blake Snell',
          ks_1:'Spencer Strider', ks_2:'Zack Wheeler', ks_3:'Blake Snell',
          era_1:'Blake Snell', era_2:'Zack Wheeler', era_3:'Spencer Strider',
          mvp_1:'Freddie Freeman', mvp_2:'Pete Alonso', mvp_3:'Ronald Acuna Jr.',
          cy_young_1:'Zack Wheeler', cy_young_2:'Spencer Strider', cy_young_3:'Blake Snell',
          roty_1:'Jackson Chourio', roty_2:'Yoshinobu Yamamoto', roty_3:'',
          team_record_leader:'Los Angeles Dodgers', team_record_wins:107,
          notes:'Dodgers best record in the NL.'
        },
        {
          id:'demo2', created_at: new Date(Date.now()-86400000).toISOString(),
          predictor_name:'StatCast Analytics', league:'AL',
          hits_1:'Bobby Witt Jr.', hits_2:'Rafael Devers', hits_3:'Steven Kwan',
          hr_1:'Yordan Alvarez', hr_2:'Aaron Judge', hr_3:'Kyle Tucker',
          rbi_1:'Yordan Alvarez', rbi_2:'Aaron Judge', rbi_3:'Kyle Tucker',
          avg_1:'Luis Arraez', avg_2:'Bobby Witt Jr.', avg_3:'Steven Kwan',
          sb_1:'Julio Rodriguez', sb_2:'Bobby Witt Jr.', sb_3:'Jose Altuve',
          wins_1:'Shane Bieber', wins_2:'Logan Gilbert', wins_3:'Pablo Lopez',
          ks_1:'Logan Gilbert', ks_2:'Shane Bieber', ks_3:'Pablo Lopez',
          era_1:'Pablo Lopez', era_2:'Shane Bieber', era_3:'Logan Gilbert',
          mvp_1:'Yordan Alvarez', mvp_2:'Bobby Witt Jr.', mvp_3:'Aaron Judge',
          cy_young_1:'Pablo Lopez', cy_young_2:'Shane Bieber', cy_young_3:'Logan Gilbert',
          roty_1:'Junior Caminero', roty_2:'Jackson Holliday', roty_3:'',
          team_record_leader:'Houston Astros', team_record_wins:98,
          notes:'Astros machine still rolling. Yordan is underpaid.'
        },
        {
          id:'demo2nl', created_at: new Date(Date.now()-86400000).toISOString(),
          predictor_name:'StatCast Analytics', league:'NL',
          hits_1:'Ronald Acuna Jr.', hits_2:'Manny Machado', hits_3:'Trea Turner',
          hr_1:'Matt Olson', hr_2:'Pete Alonso', hr_3:'Kyle Schwarber',
          rbi_1:'Matt Olson', rbi_2:'Pete Alonso', rbi_3:'Manny Machado',
          avg_1:'Luis Arraez', avg_2:'Ronald Acuna Jr.', avg_3:'Manny Machado',
          sb_1:'Ronald Acuna Jr.', sb_2:'Elly De La Cruz', sb_3:'Trea Turner',
          wins_1:'Spencer Strider', wins_2:'Zack Wheeler', wins_3:'Max Fried',
          ks_1:'Spencer Strider', ks_2:'Zack Wheeler', ks_3:'Max Fried',
          era_1:'Max Fried', era_2:'Spencer Strider', era_3:'Zack Wheeler',
          mvp_1:'Ronald Acuna Jr.', mvp_2:'Matt Olson', mvp_3:'Manny Machado',
          cy_young_1:'Spencer Strider', cy_young_2:'Zack Wheeler', cy_young_3:'Max Fried',
          roty_1:'Jackson Chourio', roty_2:'Yoshinobu Yamamoto', roty_3:'',
          team_record_leader:'Atlanta Braves', team_record_wins:102,
          notes:'Braves are the class of the NL.'
        },
      ]);
    }
    setLoading(false);
  }, []);

  useEffect(() => { loadEntries(); }, [loadEntries]);

  // Group entries by predictor, one card per person
  const grouped = (() => {
    const seen = new Set();
    return entries.reduce((acc, e) => {
      if (!seen.has(e.predictor_name)) {
        seen.add(e.predictor_name);
        acc.push({
          name: e.predictor_name,
          alEntry: entries.find(x => x.predictor_name === e.predictor_name && x.league === 'AL'),
          nlEntry: entries.find(x => x.predictor_name === e.predictor_name && x.league === 'NL'),
        });
      }
      return acc;
    }, []);
  })();

  const filtered = grouped.filter(g => {
    if (!search) return true;
    return [g.alEntry, g.nlEntry].filter(Boolean).some(e =>
      Object.values(e).some(v => typeof v === 'string' && v.toLowerCase().includes(search.toLowerCase()))
    );
  });

  const alCount = entries.filter(e => e.league === 'AL').length;
  const nlCount = entries.filter(e => e.league === 'NL').length;

  // ── CRUD ──────────────────────────────────────────────────────────
  const handleCreate = async (form) => {
    const alRow = { predictor_name: form.predictor_name, league: 'AL', ...form.al };
    const nlRow = { predictor_name: form.predictor_name, league: 'NL', ...form.nl };
    if (isDemo) {
      const ts = new Date().toISOString();
      const id = Date.now().toString();
      setEntries(prev => [
        { ...alRow, id: id + '_al', created_at: ts },
        { ...nlRow, id: id + '_nl', created_at: ts },
        ...prev,
      ]);
      setShowForm(false);
      showToast('AL & NL picks locked in! ⚾', 'success');
      return;
    }
    const { data, error } = await supabase
      .from('mlb_predictions').insert([alRow, nlRow]).select();
    if (error) throw error;
    setEntries(prev => [...data, ...prev]);
    setShowForm(false);
    showToast('AL & NL picks locked in! ⚾', 'success');
  };

  const handleEditClick = (entry) => {
    const name = entry.predictor_name;
    const alEntry = entries.find(e => e.predictor_name === name && e.league === 'AL');
    const nlEntry = entries.find(e => e.predictor_name === name && e.league === 'NL');
    setEditEntry({
      predictor_name: name,
      alId: alEntry?.id || null,
      nlId: nlEntry?.id || null,
      al: extractLeagueFields(alEntry),
      nl: extractLeagueFields(nlEntry),
    });
  };

  const handleUpdate = async (form) => {
    const alData = { predictor_name: form.predictor_name, league: 'AL', ...form.al };
    const nlData = { predictor_name: form.predictor_name, league: 'NL', ...form.nl };
    if (isDemo) {
      setEntries(prev => {
        const next = [...prev];
        const upsert = (data, id, league) => {
          const idx = next.findIndex(e => e.id === id);
          if (idx >= 0) next[idx] = { ...data, id, created_at: next[idx].created_at };
          else next.unshift({ ...data, id: Date.now() + '_' + league.toLowerCase(), created_at: new Date().toISOString() });
        };
        upsert(alData, form.alId, 'AL');
        upsert(nlData, form.nlId, 'NL');
        return next;
      });
      setEditEntry(null);
      showToast('Picks updated! ✓', 'success');
      return;
    }
    if (form.alId) {
      const { error } = await supabase.from('mlb_predictions').update(alData).eq('id', form.alId);
      if (error) throw error;
    } else {
      const { error } = await supabase.from('mlb_predictions').insert([alData]);
      if (error) throw error;
    }
    if (form.nlId) {
      const { error } = await supabase.from('mlb_predictions').update(nlData).eq('id', form.nlId);
      if (error) throw error;
    } else {
      const { error } = await supabase.from('mlb_predictions').insert([nlData]);
      if (error) throw error;
    }
    await loadEntries();
    setEditEntry(null);
    showToast('Picks updated! ✓', 'success');
  };

  const handleDelete = async (alId, nlId) => {
    if (!confirm('Remove this prediction?')) return;
    const ids = [alId, nlId].filter(Boolean);
    if (isDemo) {
      setEntries(prev => prev.filter(e => !ids.includes(e.id)));
      showToast('Prediction removed', 'success');
      return;
    }
    for (const id of ids) {
      const { error } = await supabase.from('mlb_predictions').delete().eq('id', id);
      if (error) { showToast(error.message, 'error'); return; }
    }
    setEntries(prev => prev.filter(e => !ids.includes(e.id)));
    showToast('Prediction removed', 'success');
  };

  return (
    <div style={{minHeight:'100vh'}}>
      <header className="header-gradient" style={{position:'sticky', top:0, zIndex:40}}>
        <div className="ticker-bar" style={{padding:'4px 0', textAlign:'center', letterSpacing:'0.2em', fontSize:'0.65rem'}}>
          ⚾ MLB 2026 SEASON PREDICTIONS — LOCK IN YOUR PICKS — DIAMOND ORACLE ⚾
        </div>
        <div style={{maxWidth:900, margin:'0 auto', padding:'12px 20px',
          display:'flex', alignItems:'center', justifyContent:'space-between', flexWrap:'wrap', gap:12}}>
          <div style={{display:'flex', alignItems:'center', gap:10}}>
            <span style={{fontSize:'1.8rem'}}>⚾</span>
            <div>
              <h1 className="logo-text" style={{fontSize:'1.6rem', lineHeight:1}}>Diamond Oracle</h1>
              <div className="tagline">MLB Stat Predictions Hub</div>
            </div>
          </div>
          <button className="btn-primary"
            style={{padding:'10px 22px', fontSize:'0.82rem', display:'flex', alignItems:'center', gap:7}}
            onClick={() => setShowForm(true)}>
            ⚾ Submit Picks
          </button>
        </div>
      </header>

      <main style={{maxWidth:900, margin:'0 auto', padding:'24px 20px'}}>
        <div style={{display:'flex', gap:12, marginBottom:20}}>
          <input className="mlb-input"
            style={{flex:1, padding:'8px 14px', fontSize:'0.83rem'}}
            placeholder="🔍  Search predictions, players…"
            value={search} onChange={e => setSearch(e.target.value)}/>
        </div>

        {loading ? (
          <div style={{textAlign:'center', padding:'60px 0', color:'rgba(255,255,255,0.3)'}}>
            <div style={{fontSize:'2.5rem', marginBottom:12}}>⚾</div>
            <div style={{fontFamily:'Oswald', letterSpacing:'0.15em'}}>LOADING PREDICTIONS…</div>
          </div>
        ) : filtered.length === 0 ? (
          <div style={{textAlign:'center', padding:'60px 20px',
            background:'rgba(255,255,255,0.02)', borderRadius:12,
            border:'1px dashed rgba(255,255,255,0.1)'}}>
            <div style={{fontSize:'3rem', marginBottom:12}}>⚾</div>
            <div style={{fontFamily:'Oswald', fontSize:'1.1rem', letterSpacing:'0.1em',
              color:'rgba(255,255,255,0.6)', marginBottom:6}}>
              {search ? 'No matching predictions' : 'No predictions yet'}
            </div>
            <div style={{fontSize:'0.8rem', color:'rgba(255,255,255,0.3)', marginBottom:20}}>
              {search ? 'Try a different search term' : 'Be the first to lock in your MLB picks!'}
            </div>
            {!search && (
              <button className="btn-primary" style={{padding:'10px 24px', fontSize:'0.8rem'}}
                onClick={() => setShowForm(true)}>⚾ Submit First Picks</button>
            )}
          </div>
        ) : (
          <div>
            <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:12}}>
              <div style={{fontFamily:'Barlow Condensed', fontSize:'0.75rem', letterSpacing:'0.1em',
                textTransform:'uppercase', color:'rgba(255,255,255,0.35)'}}>
                {filtered.length} predictor{filtered.length !== 1 ? 's' : ''} found
              </div>
              <div style={{display:'flex', alignItems:'center', gap:6}}>
                <div className="pulse-dot"/>
                <span style={{fontSize:'0.7rem', color:'rgba(255,255,255,0.3)',
                  fontFamily:'Barlow Condensed', letterSpacing:'0.05em'}}>Live</span>
              </div>
            </div>
            {filtered.map(g => (
              <PredictionCard key={g.name} name={g.name} alEntry={g.alEntry} nlEntry={g.nlEntry}
                onEdit={handleEditClick} onDelete={handleDelete}/>
            ))}
          </div>
        )}
      </main>

      {showForm && (
        <PredictionForm mode="create" onSave={handleCreate} onCancel={() => setShowForm(false)}/>
      )}
      {editEntry && (
        <PredictionForm mode="edit" initial={editEntry} onSave={handleUpdate} onCancel={() => setEditEntry(null)}/>
      )}

      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)}/>}

      <footer style={{borderTop:'1px solid var(--mlb-border)', marginTop:40, padding:'20px',
        textAlign:'center', color:'rgba(255,255,255,0.2)',
        fontFamily:'Barlow Condensed', fontSize:'0.75rem', letterSpacing:'0.15em', textTransform:'uppercase'}}>
        ⚾ Diamond Oracle — MLB 2026 Predictions · Not affiliated with Major League Baseball
      </footer>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
