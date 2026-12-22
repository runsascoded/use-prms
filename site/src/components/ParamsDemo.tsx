import { useState, useMemo, useEffect } from 'react'
import { useLocation, Link } from 'react-router-dom'
import { FaGithub, FaTimes } from 'react-icons/fa'
import Tooltip from '@mui/material/Tooltip'
import {
  clearParams,
  cleanUrl,
  codesParam,
  permutationParam,
  intParam,
  datesParam,
  describeParams,
  useParamReflection,
  queryStrategy,
  hashStrategy,
  type Param,
  type ParamOwner,
  type ParamReflection,
  stringParam,
  useUrlState,
} from 'use-prms'
import { FloatDemo } from './FloatDemo'
import { MapDemo } from './MapDemo'
import { useDemoSectionSpy, useSpyMode, SectionSpyPanel, SectionTOC } from './SectionSpy'

const themes = ['light', 'dark', 'auto'] as const
export type Theme = typeof themes[number]
export { themes }

// Color palette for param sections (soft pastels that work in light/dark)
const paramColors = [
  'rgba(99, 102, 241, 0.15)',   // indigo
  'rgba(236, 72, 153, 0.15)',   // pink
  'rgba(34, 197, 94, 0.15)',    // green
  'rgba(249, 115, 22, 0.15)',   // orange
  'rgba(14, 165, 233, 0.15)',   // sky
  'rgba(168, 85, 247, 0.15)',   // purple
  'rgba(234, 179, 8, 0.15)',    // yellow
  'rgba(20, 184, 166, 0.15)',   // teal
  'rgba(239, 68, 68, 0.15)',    // red
  'rgba(107, 114, 128, 0.15)',  // gray
  'rgba(132, 204, 22, 0.15)',   // lime (alias)
  'rgba(245, 158, 11, 0.15)',   // amber (dates)
] as const

// Stronger versions for hover
const paramColorsStrong = [
  'rgba(99, 102, 241, 0.35)',
  'rgba(236, 72, 153, 0.35)',
  'rgba(34, 197, 94, 0.35)',
  'rgba(249, 115, 22, 0.35)',
  'rgba(14, 165, 233, 0.35)',
  'rgba(168, 85, 247, 0.35)',
  'rgba(234, 179, 8, 0.35)',
  'rgba(20, 184, 166, 0.35)',
  'rgba(239, 68, 68, 0.35)',
  'rgba(107, 114, 128, 0.35)',
  'rgba(132, 204, 22, 0.35)',   // lime (alias)
  'rgba(245, 158, 11, 0.35)',   // amber (dates)
] as const

// Map param keys to color indices (params in same section share color)
const paramKeyColors: Record<string, number> = {
  e: 0,      // enabled (boolean)
  n: 1,      // name (string)
  c: 2,      // count (int) - Numbers section
  r: 2,      // ratio (float) - Numbers section (same color as c)
  t: 3,      // theme (enum)
  tags: 4,   // tags (strings array)
  p: 5,      // pagination
  y: 6,      // metric (code) - Code Mapping section
  rg: 6,     // regions (codes) - Code Mapping section (same color as y)
  dy: 6,     // day types (codes, default + group) - Code Mapping section
  o: 3,      // borough order (permutation, as its index)
  oc: 3,     // borough order (permutation, as codes)
  tag: 7,    // multi tags - Multi-Value section
  id: 7,     // multi ids - Multi-Value section (same color as tag)
  bx: 8,     // batch x - Batch Updates section
  by: 8,     // batch y - Batch Updates section
  v: 9,      // binary float - Binary Encoding section
  f: 9,      // approx float - Approximate Encoding section
  xy: 9,     // point - Point Encoding section
  ll: 9,     // map view - Map View section
  m: 10,     // material id (alias canonical)
  mp: 10,    // material id (alias shorthand)
  _: 1,      // flag pack (reuse pink — string-ish)
  dates: 11, // date set (datesParam)
  dl: 11,    // half-open date window (datesParam w/ latest/genesis)
  d: 0,      // debounced int
}

// Keys that should highlight together (same section)
const keyGroups: string[][] = [
  ['c', 'r'],              // Numbers section
  ['y', 'rg', 'dy'],       // Code Mapping section
  ['o', 'oc'],             // Permutation section
  ['tag', 'id'],           // Multi-Value section
  ['bx', 'by'],            // Batch section
  ['v', 'f', 'xy', 'll'],  // Binary Encoding sections
  ['m', 'mp'],             // Alias section
]

// Map param keys to section ids for click-to-jump
const paramKeySections: Record<string, string> = {
  e: 'section-boolean',
  n: 'section-string',
  c: 'section-numbers',
  r: 'section-numbers',
  t: 'section-enum',
  tags: 'section-strings',
  p: 'section-pagination',
  y: 'section-codes',
  rg: 'section-codes',
  dy: 'section-codes',
  o: 'section-permutation',
  oc: 'section-permutation',
  tag: 'section-multi',
  id: 'section-multi',
  bx: 'section-batch',
  by: 'section-batch',
  v: 'section-binary',
  f: 'section-approximate',
  xy: 'section-point',
  ll: 'section-map',
  m: 'section-alias',
  mp: 'section-alias',
  _: 'section-flagpack',
  dates: 'section-dates',
  dl: 'section-dates',
  d: 'section-debounce',
}

// Expand a set of active keys to include all keys in the same group
function expandKeyGroups(keys: string[]): string[] {
  const expanded = new Set(keys)
  for (const key of keys) {
    for (const group of keyGroups) {
      if (group.includes(key)) {
        group.forEach(k => expanded.add(k))
      }
    }
  }
  return Array.from(expanded)
}

const metrics = { Rides: 'r', Minutes: 'm', Distance: 'd' } as const
export type Metric = keyof typeof metrics
export { metrics }

const regions = ['NYC', 'JC', 'HOB'] as const
export type Region = typeof regions[number]
const regionCodes = { NYC: 'n', JC: 'j', HOB: 'h' } as const
export { regions, regionCodes }

const dayTypes = ['Weekday', 'Saturday', 'Sunday', 'Holiday'] as const
export type DayType = typeof dayTypes[number]
// Omitted for the default (no holidays); `e` writes Saturday + Sunday: ?dy=weh is all four.
export const dayTypesParam = codesParam<DayType>(dayTypes, { Weekday: 'w', Saturday: 's', Sunday: 'u', Holiday: 'h' }, {
  default: ['Weekday', 'Saturday', 'Sunday'],
  groups: { e: ['Saturday', 'Sunday'] },
})

const boroughs = ['Manhattan', 'Brooklyn', 'Queens', 'Bronx', 'Staten Island'] as const
export type Borough = typeof boroughs[number]
// An order of the five, as its index among all 120 (omitted in this order)
export const boroughOrderParam = permutationParam<Borough>(boroughs, { default: boroughs })
// The same, as its leading boroughs' codes: `qb` is Queens, Brooklyn, then the rest
const boroughCodes = { Manhattan: 'm', Brooklyn: 'b', Queens: 'q', Bronx: 'x', 'Staten Island': 's' } as const
export const boroughCodeOrderParam = permutationParam<Borough>(boroughs, { codes: boroughCodes, default: boroughs })

/** A reorderable list: each item but the first has a button moving it up one place. */
function OrderList({ label, order, setOrder }: { label: string; order: Borough[]; setOrder: (v: Borough[]) => void }) {
  const moveUp = (i: number) => {
    const next = [...order]
    ;[next[i - 1], next[i]] = [next[i], next[i - 1]]
    setOrder(next)
  }
  return (
    <ol className="perm-list" aria-label={label}>
      {order.map((b, i) => (
        <li key={b}>
          <button aria-label={`Move ${b} up`} disabled={i === 0} onClick={() => moveUp(i)}>↑</button>
          {b}
        </li>
      ))}
    </ol>
  )
}

function UrlDisplay({
  search,
  activeKeys,
  onReset,
  mode,
  onHoverKey,
}: {
  search: string
  activeKeys: string[]
  onReset: () => void
  mode: 'query' | 'hash'
  onHoverKey: (keys: string[] | null) => void
}) {
  const segments = useMemo(() => {
    if (!search) return []
    const params = search.slice(1).split('&')
    const firstPrefix = mode === 'hash' ? '#' : '?'
    return params.map((param, i) => {
      const key = param.split('=')[0]
      const prefix = i === 0 ? firstPrefix : '&'
      const colorIdx = paramKeyColors[key] ?? 0
      return { key, text: prefix + param, colorIdx }
    })
  }, [search, mode])

  return (
    <div className="url-bar">
      <div className="url-bar-header">
        <span className="url-bar-label">Preview</span>
      </div>
      <div className="url-display">
        <span className="url-text">
          /
          {segments.map((seg, i) => {
            const isActive = activeKeys.includes(seg.key)
            const bgColor = isActive ? paramColorsStrong[seg.colorIdx] : paramColors[seg.colorIdx]
            const sectionId = paramKeySections[seg.key]
            const handleClick = sectionId ? () => {
              document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            } : undefined
            return (
              <span
                key={i}
                className={isActive ? 'highlight' : ''}
                style={{ backgroundColor: bgColor, borderRadius: '3px', padding: '0 2px', cursor: sectionId ? 'pointer' : undefined }}
                onClick={handleClick}
                onMouseEnter={() => onHoverKey([seg.key])}
                onMouseLeave={() => onHoverKey(null)}
              >
                {seg.text}
              </span>
            )
          })}
        </span>
        {search && (
          <button className="url-reset" onClick={onReset} title="Reset all params">
            <FaTimes size={16} />
          </button>
        )}
      </div>
    </div>
  )
}

export interface ParamValues {
  enabled: boolean
  setEnabled: (v: boolean) => void
  name: string | undefined
  setName: (v: string | undefined) => void
  count: number
  setCount: (v: number) => void
  ratio: number
  setRatio: (v: number) => void
  theme: Theme
  setTheme: (v: Theme) => void
  tags: string[]
  setTags: (v: string[]) => void
  page: { offset: number; pageSize: number }
  setPage: (v: { offset: number; pageSize: number }) => void
  metric: Metric
  setMetric: (v: Metric) => void
  selectedRegions: Region[]
  setSelectedRegions: (v: Region[]) => void
  selectedDayTypes: DayType[]
  setSelectedDayTypes: (v: DayType[]) => void
  boroughOrder: Borough[]
  setBoroughOrder: (v: Borough[]) => void
  boroughCodeOrder: Borough[]
  setBoroughCodeOrder: (v: Borough[]) => void
  multiTags: string[]
  setMultiTags: (v: string[]) => void
  multiIds: number[]
  setMultiIds: (v: number[]) => void
  batch: { bx: number; by: number }
  setBatch: (v: Partial<{ bx: number; by: number }>) => void
  materialId: string | undefined
  setMaterialId: (v: string | undefined) => void
  flags: { Z: boolean; H: boolean; A: boolean; C: boolean; L: boolean; E: boolean }
  setFlags: (v: { Z: boolean; H: boolean; A: boolean; C: boolean; L: boolean; E: boolean }) => void
  dates: string[]
  setDates: (v: string[]) => void
  // Hook for FloatDemo (passed from parent to use correct mode)
  useUrlState: typeof useUrlState
}

interface ParamsDemoProps extends ParamValues {
  mode: 'query' | 'hash'
}

export function ParamsDemo({
  mode,
  enabled, setEnabled,
  name, setName,
  count, setCount,
  ratio, setRatio,
  theme, setTheme,
  tags, setTags,
  page, setPage,
  metric, setMetric,
  selectedRegions, setSelectedRegions,
  selectedDayTypes, setSelectedDayTypes,
  boroughOrder, setBoroughOrder,
  boroughCodeOrder, setBoroughCodeOrder,
  multiTags, setMultiTags,
  multiIds, setMultiIds,
  batch, setBatch,
  materialId, setMaterialId,
  flags, setFlags,
  dates, setDates,
  useUrlState,
}: ParamsDemoProps) {
  const location = useLocation()
  const [activeKeys, setActiveKeys] = useState<string[]>([])
  const [urlHoverKeys, setUrlHoverKeys] = useState<string[] | null>(null)
  const [spyMode, setSpyMode] = useSpyMode(mode)
  useDemoSectionSpy(spyMode)

  // Combined active keys from section hover and URL hover, expanded to include grouped keys
  const combinedActiveKeys = expandKeyGroups(urlHoverKeys ?? activeKeys)

  const activate = (...keys: string[]) => () => setActiveKeys(keys)
  const deactivate = () => setActiveKeys([])

  const search = mode === 'hash' ? location.hash : location.search
  const params = search.slice(1) // Remove leading ? or #

  // Build link to alternate mode, preserving params
  const altPath = mode === 'query' ? '/hash' : '/'
  const altLink = mode === 'query'
    ? { pathname: altPath, hash: params ? `#${params}` : '' }
    : { pathname: altPath, search: params ? `?${params}` : '' }

  const handleReset = () => {
    clearParams(mode)
  }

  // Register human copy for the reflection panel below (a `describeParams`
  // catalogue, keyed to this page's strategy). Merges under the live hooks
  // Home/HashDemo mounted. Disposed on unmount / mode change.
  useEffect(() => describeParams(PARAM_DOCS, { strategy: mode }), [mode])
  // The section spy's `?s=` is always in the query, even under /hash. In param
  // mode the spy registers it itself (labeling each section's value with its
  // title); this entry adds a description, and keeps the row standing in the
  // other modes instead of a "Not recognized" line that comes and goes
  // (shifting the page) as the spy names and clears sections.
  useEffect(() => describeParams({ s: SECTION_DOC }, { strategy: 'query' }), [])

  // Get background color for a section based on its param keys
  const getSectionStyle = (keys: string[]) => {
    const isActive = keys.some(k => combinedActiveKeys.includes(k))
    const colorIdx = paramKeyColors[keys[0]] ?? 0
    return {
      backgroundColor: isActive ? paramColorsStrong[colorIdx] : paramColors[colorIdx],
    }
  }

  const toggleTag = (tag: string) => {
    if (tags.includes(tag)) {
      setTags(tags.filter(t => t !== tag))
    } else {
      setTags([...tags, tag])
    }
  }

  const toggleRegion = (region: Region) => {
    if (selectedRegions.includes(region)) {
      setSelectedRegions(selectedRegions.filter(r => r !== region))
    } else {
      setSelectedRegions([...selectedRegions, region])
    }
  }

  const toggleDayType = (dayType: DayType) => {
    setSelectedDayTypes(selectedDayTypes.includes(dayType)
      ? selectedDayTypes.filter(d => d !== dayType)
      : [...selectedDayTypes, dayType])
  }

  const toggleMultiTag = (tag: string) => {
    if (multiTags.includes(tag)) {
      setMultiTags(multiTags.filter(t => t !== tag))
    } else {
      setMultiTags([...multiTags, tag])
    }
  }

  return (
    <>
      <h1>
        use-prms
        {' '}<a href="https://github.com/runsascoded/use-prms" className="title-github" title="GitHub" target="_blank">
          <FaGithub size={24} />
        </a>
      </h1>
      <p className="badges">
        <a href="https://www.npmjs.com/package/use-prms" target="_blank"><img src="https://img.shields.io/npm/v/use-prms" alt="npm version" /></a>
        {' '}<a href="https://www.npmjs.com/package/use-prms" target="_blank"><img src="https://img.shields.io/npm/l/use-prms" alt="license" /></a>
        {' '}<a href="https://bundlephobia.com/package/use-prms" target="_blank"><img src="https://img.shields.io/bundlephobia/minzip/use-prms" alt="bundle size" /></a>
      </p>
      <p className="subtitle">
        Type-safe URL-parameter management hooks.
      </p>
      <div className="examples">
        <h2>Live examples</h2>
        <ul>
          <li>
            <a href="https://awair.runsascoded.com" target="_blank">awair.runsascoded.com</a>
            {' '}(e.g. <a href="https://awair.runsascoded.com/?d=+br&y=thZ&t=-3d" className="example-url" target="_blank">?d=+br&y=thZ&t=-3d</a>)
            {' '}<Tooltip title="View use-prms usage on GitHub" arrow><a href="https://github.com/search?q=repo%3Arunsascoded%2Fawair+use-prms&type=code" className="example-gh" target="_blank"><FaGithub size={18} /></a></Tooltip>
          </li>
          <li>
            <a href="https://ctbk.dev" target="_blank">ctbk.dev</a>
            {' '}(e.g. <a href="https://ctbk.dev/?y=m&s=b&rt=ce&d=2002-&pct" className="example-url" target="_blank">?y=m&s=b&rt=ce&d=2002-&pct</a>)
            {' '}<Tooltip title="View use-prms usage on GitHub" arrow><a href="https://github.com/search?q=repo%3Ahudcostreets%2Fctbk.dev+use-prms&type=code" className="example-gh" target="_blank"><FaGithub size={18} /></a></Tooltip>
          </li>
          <li>
            <a href="https://kbd.rbw.sh" target="_blank">kbd.rbw.sh</a>
            {' '}(e.g. <a href="https://kbd.rbw.sh/?t=dark" className="example-url" target="_blank">?t=dark</a>)
            {' '}<Tooltip title="View use-prms usage on GitHub" arrow><a href="https://github.com/search?q=repo%3Arunsascoded%2Fuse-kbd+use-prms&type=code" className="example-gh" target="_blank"><FaGithub size={18} /></a></Tooltip>
          </li>
        </ul>
      </div>
      <h2>Demo</h2>
      <p className="intro">
        Interact with the controls below to see how values are encoded in the URL.
        {mode === 'query' ? ' Parameters appear in the query string (?key=value).' : ' Parameters appear in the hash fragment (#key=value).'}
        {' '}<Link to={altLink}>{mode === 'query' ? 'Hash' : 'Query'} params are also supported.</Link>
      </p>
      <div className="examples">
        <h3>Examples:</h3>
        <ul>
          {mode === 'query' ? (
            <>
              <li><span className="try-label">Basics</span> <Link to="/?e&c=5&r=1.5" className="example-url">?e&c=5&r=1.5</Link></li>
              <li><span className="try-label">Text</span> <Link to="/?n=hello+world&tags=react+vue" className="example-url">?n=hello+world&tags=react+vue</Link></li>
              <li><span className="try-label">Full</span> <Link to="/?e&t=auto&p=40+50&y=m&rg=nj" className="example-url">?e&t=auto&p=40+50&y=m&rg=nj</Link></li>
            </>
          ) : (
            <>
              <li><span className="try-label">Basics</span> <Link to="/hash#e&c=5&r=1.5" className="example-url">#e&c=5&r=1.5</Link></li>
              <li><span className="try-label">Text</span> <Link to="/hash#n=hello+world&tags=react+vue" className="example-url">#n=hello+world&tags=react+vue</Link></li>
              <li><span className="try-label">Full</span> <Link to="/hash#e&t=auto&p=40+50&y=m&rg=nj" className="example-url">#e&t=auto&p=40+50&y=m&rg=nj</Link></li>
            </>
          )}
        </ul>
      </div>

      <UrlDisplay search={search} activeKeys={combinedActiveKeys} onReset={handleReset} mode={mode} onHoverKey={setUrlHoverKeys} />

      <ReflectionPanel mode={mode} onHoverKey={setUrlHoverKeys} />

      <SectionTOC />
      <SectionSpyPanel spyMode={spyMode} setSpyMode={setSpyMode} pageMode={mode} />

      {/* Boolean */}
      <section id="section-boolean" className="section" style={getSectionStyle(['e'])} onMouseEnter={activate('e')} onMouseLeave={deactivate}>
        <h2>Boolean (boolParam)</h2>
        <div className="controls">
          <button
            className={enabled ? 'active' : ''}
            onClick={() => setEnabled(!enabled)}
            onFocus={activate('e')}
            onBlur={deactivate}
          >
            {enabled ? 'Enabled' : 'Disabled'}
          </button>
        </div>
        <details className="code-sample">
          <summary>Code</summary>
          <pre>{`const [enabled, setEnabled] = useUrlState('e', boolParam)`}</pre>
        </details>
      </section>

      {/* String */}
      <section id="section-string" className="section" style={getSectionStyle(['n'])} onMouseEnter={activate('n')} onMouseLeave={deactivate}>
        <h2>String (stringParam)</h2>
        <div className="controls">
          <div className="control-group">
            <label>Name</label>
            <input
              type="text"
              value={name ?? ''}
              onChange={e => setName(e.target.value || undefined)}
              onFocus={activate('n')}
              onBlur={deactivate}
              placeholder="Enter name..."
            />
          </div>
        </div>
        <details className="code-sample">
          <summary>Code</summary>
          <pre>{`const [name, setName] = useUrlState('n', stringParam())`}</pre>
        </details>
      </section>

      {/* Numbers */}
      <section id="section-numbers" className="section" style={getSectionStyle(['c', 'r'])} onMouseEnter={activate('c', 'r')} onMouseLeave={deactivate}>
        <h2>Numbers (intParam, floatParam)</h2>
        <div className="controls">
          <div className="control-group">
            <label>Count (int, default=0)</label>
            <input
              type="number"
              value={count}
              onChange={e => setCount(parseInt(e.target.value) || 0)}
              onFocus={activate('c')}
              onBlur={deactivate}
            />
          </div>
          <div className="control-group">
            <label>Ratio (float, default=1.0)</label>
            <input
              type="number"
              step="0.1"
              value={ratio}
              onChange={e => setRatio(parseFloat(e.target.value) || 1.0)}
              onFocus={activate('r')}
              onBlur={deactivate}
            />
          </div>
        </div>
        <details className="code-sample">
          <summary>Code</summary>
          <pre>{`const [count, setCount] = useUrlState('c', intParam(0))
const [ratio, setRatio] = useUrlState('r', floatParam(1.0))`}</pre>
        </details>
      </section>

      {/* Enum */}
      <section id="section-enum" className="section" style={getSectionStyle(['t'])} onMouseEnter={activate('t')} onMouseLeave={deactivate}>
        <h2>Enum (enumParam)</h2>
        <div className="controls">
          {themes.map(t => (
            <button
              key={t}
              className={theme === t ? 'active' : ''}
              onClick={() => setTheme(t)}
              onFocus={activate('t')}
              onBlur={deactivate}
            >
              {t}
            </button>
          ))}
        </div>
        <details className="code-sample">
          <summary>Code</summary>
          <pre>{`const themes = ['light', 'dark', 'auto'] as const
type Theme = typeof themes[number]

const [theme, setTheme] = useUrlState('t', enumParam<Theme>('light', themes))`}</pre>
        </details>
      </section>

      {/* Strings Array */}
      <section id="section-strings" className="section" style={getSectionStyle(['tags'])} onMouseEnter={activate('tags')} onMouseLeave={deactivate}>
        <h2>String Array (stringsParam)</h2>
        <div className="controls">
          <div className="tag-list">
            {['react', 'vue', 'svelte', 'solid'].map(tag => (
              <span
                key={tag}
                className={`tag ${tags.includes(tag) ? 'selected' : ''}`}
                onClick={() => toggleTag(tag)}
              >
                {tag}
              </span>
            ))}
          </div>
        </div>
        <details className="code-sample">
          <summary>Code</summary>
          <pre>{`// Space-separated in URL: ?tags=react+vue
const [tags, setTags] = useUrlState('tags', stringsParam([], ' '))`}</pre>
        </details>
      </section>

      {/* Pagination */}
      <section id="section-pagination" className="section" style={getSectionStyle(['p'])} onMouseEnter={activate('p')} onMouseLeave={deactivate}>
        <h2>Pagination (paginationParam)</h2>
        <div className="controls">
          <div className="control-group">
            <label>Offset</label>
            <input
              type="number"
              value={page.offset}
              step={page.pageSize}
              onChange={e => setPage({ ...page, offset: parseInt(e.target.value) || 0 })}
              onFocus={activate('p')}
              onBlur={deactivate}
            />
          </div>
          <div className="control-group">
            <label>Page Size</label>
            <select
              value={page.pageSize}
              onChange={e => setPage({ ...page, pageSize: parseInt(e.target.value) })}
              onFocus={activate('p')}
              onBlur={deactivate}
            >
              {[10, 20, 50, 100].map(size => (
                <option key={size} value={size}>{size}</option>
              ))}
            </select>
          </div>
          <button
            onClick={() => setPage({ ...page, offset: page.offset + page.pageSize })}
            onFocus={activate('p')}
            onBlur={deactivate}
          >
            Next Page
          </button>
        </div>
        <details className="code-sample">
          <summary>Code</summary>
          <pre>{`// Encodes as offset+pageSize: ?p=40+50
const [page, setPage] = useUrlState('p', paginationParam({ offset: 0, pageSize: 10 }))`}</pre>
        </details>
      </section>

      {/* Code Params */}
      <section id="section-codes" className="section" style={getSectionStyle(['y', 'rg', 'dy'])} onMouseEnter={activate('y', 'rg', 'dy')} onMouseLeave={deactivate}>
        <h2>Code Mapping (codeParam, codesParam)</h2>
        <div className="controls">
          <div className="control-group">
            <label>Metric (single)</label>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              {(Object.keys(metrics) as Metric[]).map(m => (
                <button
                  key={m}
                  className={metric === m ? 'active' : ''}
                  onClick={() => setMetric(m)}
                  onFocus={activate('y')}
                  onBlur={deactivate}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
          <div className="control-group">
            <label>Regions (multi)</label>
            <div className="tag-list">
              {regions.map(r => (
                <span
                  key={r}
                  className={`tag ${selectedRegions.includes(r) ? 'selected' : ''}`}
                  onClick={() => toggleRegion(r)}
                >
                  {r}
                </span>
              ))}
            </div>
          </div>
          <div className="control-group">
            <label>Day types (default + group)</label>
            <div className="tag-list day-types">
              {dayTypes.map(d => (
                <span
                  key={d}
                  className={`tag ${selectedDayTypes.includes(d) ? 'selected' : ''}`}
                  onClick={() => toggleDayType(d)}
                >
                  {d}
                </span>
              ))}
            </div>
          </div>
        </div>
        <details className="code-sample">
          <summary>Code</summary>
          <pre>{`// Map display values to short codes: Rides↔r, Minutes↔m, Distance↔d
const metrics = { Rides: 'r', Minutes: 'm', Distance: 'd' } as const
const [metric, setMetric] = useUrlState('y', codeParam<Metric>('Rides', metrics))

// Multi-select codes: ?rg=nj (NYC + JC), omitted when all are selected
const regionCodes = { NYC: 'n', JC: 'j', HOB: 'h' } as const
const [regions, setRegions] = useUrlState('rg', codesParam<Region>(['NYC', 'JC', 'HOB'], regionCodes))

// A default other than "all", and a code for a group: omitted for weekdays + weekends,
// ?dy=e for Saturday + Sunday, ?dy=weh for all four
const dayTypesParam = codesParam<DayType>(['Weekday', 'Saturday', 'Sunday', 'Holiday'],
  { Weekday: 'w', Saturday: 's', Sunday: 'u', Holiday: 'h' },
  { default: ['Weekday', 'Saturday', 'Sunday'], groups: { e: ['Saturday', 'Sunday'] } })
const [dayTypes, setDayTypes] = useUrlState('dy', dayTypesParam)`}</pre>
        </details>
      </section>

      {/* Permutation */}
      <section id="section-permutation" className="section" style={getSectionStyle(['o', 'oc'])} onMouseEnter={activate('o', 'oc')} onMouseLeave={deactivate}>
        <h2>Permutation (permutationParam)</h2>
        <p className="section-intro">
          The same order written two ways. Its index among all 120 orders is short but opaque; its leading
          items' codes are longer (up to 4 characters here, against 2) but readable, and each item keeps its
          place in old links whatever happens to the others.
        </p>
        <div className="controls">
          <div className="control-group">
            <label>As its index (<code>o={boroughOrderParam.encode(boroughOrder) ?? ''}</code>)</label>
            <OrderList label="Order as an index" order={boroughOrder} setOrder={setBoroughOrder} />
          </div>
          <div className="control-group">
            <label>As codes (<code>oc={boroughCodeOrderParam.encode(boroughCodeOrder) ?? ''}</code>)</label>
            <OrderList label="Order as codes" order={boroughCodeOrder} setOrder={setBoroughCodeOrder} />
          </div>
        </div>
        <details className="code-sample">
          <summary>Code</summary>
          <pre>{`const boroughs = ['Manhattan', 'Brooklyn', 'Queens', 'Bronx', 'Staten Island'] as const

// As its index among all orders (5 items: 120 → 1-2 chars): ?o=1 swaps the first two.
// Appending to the list keeps old URLs' orders (new items go last).
const [order, setOrder] = useUrlState('o', permutationParam(boroughs, { default: boroughs }))

// As its leading items' codes, until the rest are in list order: ?oc=qb is Queens, Brooklyn, then the rest.
const codes = { Manhattan: 'm', Brooklyn: 'b', Queens: 'q', Bronx: 'x', 'Staten Island': 's' }
const [order2, setOrder2] = useUrlState('oc', permutationParam(boroughs, { codes, default: boroughs }))

// Without \`default\`: null when absent (for a default order computed from data)`}</pre>
        </details>
      </section>

      {/* Multi-value params */}
      <section id="section-multi" className="section" style={getSectionStyle(['tag', 'id'])} onMouseEnter={activate('tag', 'id')} onMouseLeave={deactivate}>
        <h2>Multi-Value (useMultiUrlState)</h2>
        <div className="controls">
          <div className="control-group">
            <label>Tags (repeated keys)</label>
            <div className="tag-list">
              {['alpha', 'beta', 'gamma'].map(tag => (
                <span
                  key={tag}
                  className={`tag ${multiTags.includes(tag) ? 'selected' : ''}`}
                  onClick={() => toggleMultiTag(tag)}
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>
          <div className="control-group">
            <label>IDs</label>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              {[1, 2, 3].map(id => (
                <button
                  key={id}
                  className={multiIds.includes(id) ? 'active' : ''}
                  onClick={() => {
                    if (multiIds.includes(id)) {
                      setMultiIds(multiIds.filter(i => i !== id))
                    } else {
                      setMultiIds([...multiIds, id])
                    }
                  }}
                  onFocus={activate('id')}
                  onBlur={deactivate}
                >
                  {id}
                </button>
              ))}
            </div>
          </div>
        </div>
        <details className="code-sample">
          <summary>Code</summary>
          <pre>{`// Repeated keys: ?tag=alpha&tag=beta&id=1&id=2
const [tags, setTags] = useMultiUrlState('tag', multiStringParam([]))
const [ids, setIds] = useMultiUrlState('id', multiIntParam([]))`}</pre>
        </details>
      </section>

      {/* Batch Updates */}
      <section id="section-batch" className="section" style={getSectionStyle(['bx', 'by'])} onMouseEnter={activate('bx', 'by')} onMouseLeave={deactivate}>
        <h2>Batch Updates (useUrlStates)</h2>
        <div className="controls">
          <div className="control-group">
            <label>X</label>
            <input
              type="number"
              value={batch.bx}
              onChange={e => setBatch({ bx: parseInt(e.target.value) || 0 })}
              onFocus={activate('bx')}
              onBlur={deactivate}
            />
          </div>
          <div className="control-group">
            <label>Y</label>
            <input
              type="number"
              value={batch.by}
              onChange={e => setBatch({ by: parseInt(e.target.value) || 0 })}
              onFocus={activate('by')}
              onBlur={deactivate}
            />
          </div>
          <button
            onClick={() => setBatch({ bx: 100, by: 200 })}
            onFocus={activate('bx', 'by')}
            onBlur={deactivate}
          >
            Set (100, 200)
          </button>
          <button
            onClick={() => setBatch({ bx: 0, by: 0 })}
            onFocus={activate('bx', 'by')}
            onBlur={deactivate}
          >
            Reset
          </button>
        </div>
        <details className="code-sample">
          <summary>Code</summary>
          <pre>{`// Update multiple params in one history entry
const { values, setValues } = useUrlStates({
  bx: intParam(0),
  by: intParam(0),
})
// values.bx, values.by
// setValues({ bx: 100, by: 200 }) - updates both atomically`}</pre>
        </details>
      </section>

      {/* Multi-key Alias */}
      <section id="section-alias" className="section" style={getSectionStyle(['m', 'mp'])} onMouseEnter={activate('m', 'mp')} onMouseLeave={deactivate}>
        <h2>Multi-key Alias (useUrlAlias)</h2>
        <p className="section-intro">
          One logical value sourced from N URL keys, with a designated <em>canonical</em> key for writes.
          Here the same <code>materialId</code> reads from either <code>?m=mp-XXX</code> (canonical) or <code>?mp=XXX</code> (shorthand);
          on mount the URL normalizes to the canonical form.
        </p>
        <div className="controls">
          <div className="control-group">
            <label>Material ID</label>
            <input
              type="text"
              value={materialId ?? ''}
              onChange={e => setMaterialId(e.target.value || undefined)}
              onFocus={activate('m', 'mp')}
              onBlur={deactivate}
              placeholder="e.g. mp-2375705"
            />
          </div>
        </div>
        <div className="examples">
          <h3>Try these URLs:</h3>
          <ul>
            {mode === 'query' ? (
              <>
                <li><span className="try-label">Canonical</span> <Link to="/?m=mp-2375705" className="example-url">?m=mp-2375705</Link> <span style={{ opacity: 0.7 }}>(unchanged)</span></li>
                <li><span className="try-label">Alias</span> <Link to="/?mp=2375705" className="example-url">?mp=2375705</Link> <span style={{ opacity: 0.7 }}>→ <code>?m=mp-2375705</code></span></li>
                <li><span className="try-label">Conflict</span> <Link to="/?m=mp-149&mp=2375705" className="example-url">?m=mp-149&mp=2375705</Link> <span style={{ opacity: 0.7 }}>→ <code>?m=mp-149</code> (canonical wins, warned)</span></li>
              </>
            ) : (
              <>
                <li><span className="try-label">Canonical</span> <Link to="/hash#m=mp-2375705" className="example-url">#m=mp-2375705</Link> <span style={{ opacity: 0.7 }}>(unchanged)</span></li>
                <li><span className="try-label">Alias</span> <Link to="/hash#mp=2375705" className="example-url">#mp=2375705</Link> <span style={{ opacity: 0.7 }}>→ <code>#m=mp-2375705</code></span></li>
                <li><span className="try-label">Conflict</span> <Link to="/hash#m=mp-149&mp=2375705" className="example-url">#m=mp-149&mp=2375705</Link> <span style={{ opacity: 0.7 }}>→ <code>#m=mp-149</code> (canonical wins, warned)</span></li>
              </>
            )}
          </ul>
        </div>
        <details className="code-sample">
          <summary>Code</summary>
          <pre>{`// Alias decoder: bare numeric id ↔ canonical 'mp-<id>'
const mpAliasParam: Param<string | undefined> = {
  encode: v => v ? v.slice(3) : undefined,
  decode: v => v ? \`mp-\${v}\` : undefined,
}

const [materialId, setMaterialId] = useUrlAlias<string>({
  keys: ['m', 'mp'] as const,  // index 0 = canonical write target
  params: { m: stringParam(), mp: mpAliasParam },
  merge: ({ m, mp }) => {
    if (m && mp && m !== mp) return new Error(\`m=\${m} vs mp=\${mp}\`)
    return m ?? mp
  },
})`}</pre>
        </details>
      </section>

      {/* Flag Pack */}
      <section id="section-flagpack" className="section" style={getSectionStyle(['_'])} onMouseEnter={activate('_')} onMouseLeave={deactivate}>
        <h2>Flag Pack (flagPackParam)</h2>
        <p className="section-intro">
          Six default-on toggles collapsed into one URL key. Letters appear in the pack only when their state differs from the spec's default — flip them all on and the key disappears entirely.
        </p>
        <div className="controls">
          {(['Z', 'H', 'A', 'C', 'L', 'E'] as const).map(k => (
            <button
              key={k}
              className={flags[k] ? 'active' : ''}
              onClick={() => setFlags({ ...flags, [k]: !flags[k] })}
              onFocus={activate('_')}
              onBlur={deactivate}
            >
              {k}: {flags[k] ? 'on' : 'off'}
            </button>
          ))}
        </div>
        <details className="code-sample">
          <summary>Code</summary>
          <pre>{`const elvisFlagsParam = flagPackParam({
  Z: true, H: true, A: true, C: true, L: true, E: true,
})
const [flags, setFlags] = useUrlState('_', elvisFlagsParam)
// flags: { Z: boolean, H: boolean, A: boolean, C: boolean, L: boolean, E: boolean }
// ?_=ZH → { Z: false, H: false, A: true, C: true, L: true, E: true }
// (absent) → all true`}</pre>
        </details>
      </section>

      {/* Date Set */}
      <DatesSection dates={dates} setDates={setDates} onActivate={activate('dates')} onDeactivate={deactivate} mode={mode} useUrlState={useUrlState} />

      {/* Debounce */}
      <DebounceSection useUrlState={useUrlState} />

      {/* Advanced: Binary Encoding */}
      <hr className="section-divider" />
      <h2 className="advanced-header">Advanced: Binary Encoding</h2>
      <div className="section-intro">
        <p>
          Some data can be very verbose when stored naively in URLs (e.g. floating-point numbers). use-prms comes with built-in base64 encoding for binary data, which can be more compact than naive <code>toString</code> representations.
        </p>
        <p>
          This section demonstrates using binary encodings for floats and XY-points, and how to build custom encodings.
        </p>
      </div>
      <FloatDemo useUrlState={useUrlState} />
      <MapDemo useUrlState={useUrlState} />
    </>
  )
}

// Half-open dates demo: a fixed genesis + a `latest` that resolves to "now".
const HALF_OPEN_GENESIS = '2026-09-01'
const todayIso = () => new Date().toISOString().slice(0, 10)
function shiftDays(iso: string, delta: number): string {
  const d = new Date(iso + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + delta)
  return d.toISOString().slice(0, 10)
}
// Inclusive ISO-date range; lexicographic compare is valid for YYYY-MM-DD.
function isoRange(start: string, end: string): string[] {
  const out: string[] = []
  for (let d = start; d <= end; d = shiftDays(d, 1)) out.push(d)
  return out
}

function DatesSection({
  dates,
  setDates,
  onActivate,
  onDeactivate,
  mode,
  useUrlState,
}: {
  dates: string[]
  setDates: (v: string[]) => void
  onActivate: () => void
  onDeactivate: () => void
  mode: 'query' | 'hash'
  useUrlState: ParamValues['useUrlState']
}) {
  const prefix = mode === 'hash' ? '/hash#' : '/?'
  // Fixed anchor week so the presets are stable regardless of when someone loads the page
  const week = ['2026-08-18', '2026-08-19', '2026-08-20', '2026-08-21', '2026-08-22', '2026-08-23', '2026-08-24']
  const scatter = ['2026-07-31', '2026-08-05', '2026-08-24', '2026-08-25']
  const yearBoundary = ['2025-12-29', '2025-12-30', '2025-12-31', '2026-01-01']

  // Half-open window: end omitted when it reaches `latest` (today), start
  // omitted when it reaches `genesis`. Both anchors re-resolve on decode.
  const winParam = useMemo(() => datesParam({ latest: todayIso, genesis: HALF_OPEN_GENESIS }), [])
  const [win, setWin] = useUrlState('dl', winParam)
  const winEncoded = winParam.encode(win)
  const winLast7 = useMemo(() => isoRange(shiftDays(todayIso(), -6), todayIso()), [])
  const winGenesis = useMemo(() => isoRange(HALF_OPEN_GENESIS, shiftDays(HALF_OPEN_GENESIS, 4)), [])
  const exLatest = winParam.encode(winLast7)
  const exGenesis = winParam.encode(winGenesis)

  return (
    <section id="section-dates" className="section" style={{ backgroundColor: dates.length ? 'transparent' : undefined }} onMouseEnter={onActivate} onMouseLeave={onDeactivate}>
      <h2>Date Sets (datesParam)</h2>
      <p className="section-intro">
        A set of ISO dates compressed via run-contraction and shared-digit inheritance. A week of URL-selected days costs 9 characters, not 90.
      </p>
      <div className="controls">
        <button onClick={() => setDates(week)}>Week (Aug 18–24, 2026)</button>
        <button onClick={() => setDates(scatter)}>Scatter (Jul 31, Aug 5, 24–25)</button>
        <button onClick={() => setDates(yearBoundary)}>Year boundary (Dec 29 – Jan 1)</button>
        <button onClick={() => setDates([])}>Clear</button>
      </div>
      <div className="controls" style={{ marginTop: '0.5rem' }}>
        <div style={{ fontSize: '0.85rem', opacity: 0.85 }}>
          <strong>{dates.length}</strong> date{dates.length === 1 ? '' : 's'}:{' '}
          {dates.length === 0
            ? <em style={{ opacity: 0.7 }}>(none — param absent from URL)</em>
            : <code>{dates.join(', ')}</code>}
        </div>
      </div>
      <div style={{ marginTop: '0.5rem', fontSize: '0.85rem' }}>
        Or try these URLs directly:
        <ul style={{ margin: '0.25rem 0 0 1.2rem', padding: 0 }}>
          <li><Link to={`${prefix}dates=260818-24`} className="example-url">?dates=260818-24</Link> <span style={{ opacity: 0.7 }}>→ a whole week</span></li>
          <li><Link to={`${prefix}dates=260731+0805+24-25`} className="example-url">?dates=260731+0805+24-25</Link> <span style={{ opacity: 0.7 }}>→ scatter with inherited digits</span></li>
          <li><Link to={`${prefix}dates=251229-260101`} className="example-url">?dates=251229-260101</Link> <span style={{ opacity: 0.7 }}>→ run across a year boundary</span></li>
        </ul>
      </div>

      <div className="half-open-demo" style={{ marginTop: '1rem', paddingTop: '0.75rem', borderTop: '1px dashed var(--border)' }}>
        <h3 style={{ margin: '0 0 0.25rem' }}>Half-open ranges (latest / genesis)</h3>
        <p className="section-intro" style={{ marginTop: 0 }}>
          Configure the param with a <code>latest</code> anchor (here: today) and a fixed{' '}
          <code>genesis</code> (<code>{HALF_OPEN_GENESIS}</code>). A run that reaches <code>latest</code>{' '}
          drops its end (<code>dl={exLatest}</code>); one that starts at <code>genesis</code> drops its
          start (<code>dl={exGenesis}</code>). The open side re-resolves on every decode, so{' '}
          <code>D-</code> means "through today" whenever the link is opened.
        </p>
        <div className="controls">
          <button onClick={() => setWin(winLast7)}>Last 7 days → today</button>
          <button onClick={() => setWin(winGenesis)}>From genesis → +4d</button>
          <button onClick={() => setWin([])}>Clear</button>
        </div>
        <div className="controls" style={{ marginTop: '0.5rem' }}>
          <div style={{ fontSize: '0.85rem', opacity: 0.85 }}>
            URL:{' '}
            <code>{winEncoded ? `${mode === 'hash' ? '#' : '?'}dl=${winEncoded}` : '(absent)'}</code>
            {' · '}<strong>{win.length}</strong> date{win.length === 1 ? '' : 's'}
            {win.length > 0 && <>: <code>{win[0]}…{win[win.length - 1]}</code></>}
          </div>
        </div>
        <details className="code-sample">
          <summary>Code</summary>
          <pre>{`const today = () => new Date().toISOString().slice(0, 10)
const [win, setWin] = useUrlState('dl', datesParam({
  latest: today,             // a run ending today → 'start-'
  genesis: '${HALF_OPEN_GENESIS}',    // a run starting here → '-end'
}))`}</pre>
        </details>
      </div>

      <details className="code-sample">
        <summary>Code</summary>
        <pre>{`import { datesParam, useUrlState } from 'use-prms'

const [dates, setDates] = useUrlState('dates', datesParam())
// ?dates=260818-24 → ['2026-08-18', ..., '2026-08-24']
// ?dates=260731+0805+24-25 → Jul 31, Aug 5, Aug 24, Aug 25 (2026)
// (empty set) → param absent from URL

// Half-open ranges: pass a 'latest' or 'genesis' anchor
const today = () => new Date().toISOString().slice(0, 10)
const [dates, setDates] = useUrlState('dates', datesParam({ latest: today }))
// ?dates=260818- → Aug 18 through today (resolved on every decode)`}</pre>
      </details>
    </section>
  )
}

function DebounceSection({ useUrlState }: { useUrlState: ParamValues['useUrlState'] }) {
  const [debouncedNum, setDebouncedNum] = useUrlState('d', intParam(0), { debounce: 500 })
  const [localCounter, setLocalCounter] = useState(0)

  return (
    <section id="section-debounce" className="section">
      <h2>Debounce (intParam + debounce)</h2>
      <div className="controls">
        <div className="control-group">
          <label>Debounced number (500ms)</label>
          <input
            type="number"
            data-testid="debounce-input"
            value={debouncedNum}
            onChange={e => setDebouncedNum(parseInt(e.target.value) || 0)}
          />
          <span data-testid="debounce-value">{debouncedNum}</span>
        </div>
        <div className="control-group">
          <label>Unrelated local state: {localCounter}</label>
          <button data-testid="debounce-bump" onClick={() => setLocalCounter(n => n + 1)}>
            Bump
          </button>
        </div>
      </div>
      <details className="code-sample">
        <summary>Code</summary>
        <pre>{`const [num, setNum] = useUrlState('d', intParam(0), { debounce: 500 })`}</pre>
      </details>
    </section>
  )
}

/**
 * Human copy for the reflection panel. A `describeParams` catalogue keyed
 * by URL key — merged under the live hooks Home/HashDemo mount, so each
 * row shows a label + description alongside its live classification.
 */
const PARAM_DOCS: Record<string, { label: string; description: string }> = {
  e: { label: 'Enabled', description: 'Boolean flag; present-and-valueless means true.' },
  n: { label: 'Name', description: 'Free-text string.' },
  c: { label: 'Count', description: 'Integer, omitted at its default of 0.' },
  r: { label: 'Ratio', description: 'Float, omitted at its default of 1.0.' },
  t: { label: 'Theme', description: 'Enum: light | dark | auto.' },
  tags: { label: 'Tags', description: 'Space-separated string list.' },
  p: { label: 'Pagination', description: 'Offset + page size, packed on one key.' },
  y: { label: 'Metric', description: 'Single value via short code.' },
  rg: { label: 'Regions', description: 'Multi-select via short codes.' },
  dy: { label: 'Day types', description: 'Multi-select; omitted at its default (no holidays), e = Saturday + Sunday.' },
  o: { label: 'Borough order', description: 'A permutation, as its index among all orders, in base 64.' },
  oc: { label: 'Borough order (codes)', description: "A permutation, as its leading items' codes." },
  tag: { label: 'Multi tags', description: 'Repeated key: ?tag=a&tag=b.' },
  id: { label: 'Multi ids', description: 'Repeated key of integers.' },
  bx: { label: 'Batch x', description: 'Batched with by into one history entry.' },
  by: { label: 'Batch y', description: 'Batched with bx into one history entry.' },
  m: { label: 'Material id', description: 'Alias: canonical m, shorthand mp → one value.' },
  _: { label: 'Flag pack', description: 'N booleans packed into one key.' },
  dates: { label: 'Date set', description: 'ISO dates contracted to runs; a week → 9 chars.' },
  dl: { label: 'Date window', description: 'Half-open date set: end omitted when it reaches "latest".' },
  d: { label: 'Debounced', description: 'Integer; URL writes trail the input by 500ms.' },
  f: { label: 'Approx float', description: 'Lossy float — base10-truncated or base64 binary.' },
  v: { label: 'Binary float', description: 'Full 64-bit float in 11 base64 chars.' },
  xy: { label: 'Point', description: 'An (x, y) pair sharing exponent bits.' },
  ll: { label: 'Map view', description: 'lat / lng / zoom packed on one key.' },
}

const SECTION_DOC = { label: 'Section', description: 'The section in view, written by the section spy (use-prms/sections).' }

/**
 * A stand-in for a library mounted in the app (say, a file browser) that keeps its own state in
 * the URL, under its `owner`. Its `?t=` (a table name) collides with the app's theme.
 */
function DemoLibrary() {
  useUrlState('t', stringParam(), { owner: 'demo-lib', describe: { label: 'Table' } })
  useUrlState('lv', stringParam('list'), { owner: 'demo-lib', describe: { label: 'Layout', description: "The library's own param." } })
  return null
}

const ownerName = (o: ParamOwner) => o ?? 'app'

/** A row's state as the panel shows it: a default written out (stale, normalizing to nothing) is "redundant". */
function stateOf(row: ParamReflection): ParamReflection['state'] | 'redundant' {
  return row.state === 'stale' && row.atDefault ? 'redundant' : row.state
}

function formatValue(value: unknown): string {
  if (value === undefined) return 'undefined'
  if (Array.isArray(value)) return `[${value.map(formatValue).join(', ')}]`
  if (value instanceof Map) return `{${[...value].map(([k, v]) => `${k}: ${formatValue(v)}`).join(', ')}}`
  if (typeof value === 'object' && value !== null) return JSON.stringify(value)
  return String(value)
}

/**
 * A panel that reflects the page's own URL: one row per registered param
 * (label, key, live value or muted default, description) plus a
 * "normalize" affordance for stale rows and a trailing "not recognized"
 * group. Reads the registry via `useParamReflection` — the library ships
 * no such component; this is a host rendering one however it likes.
 */
function ReflectionPanel({ mode, onHoverKey }: {
  mode: 'query' | 'hash'
  onHoverKey: (keys: string[] | null) => void
}) {
  const { params, unknown } = useParamReflection({ strategy: mode })
  const [library, setLibrary] = useState(false)
  const strategy = mode === 'hash' ? hashStrategy : queryStrategy
  const sorted = [...params].sort((a, b) => a.key.localeCompare(b.key))

  const normalize = (row: ParamReflection) => {
    cleanUrl({ [row.key]: row.param as Param<unknown> }, { stale: 'normalize' }, strategy)
  }
  const reset = (row: ParamReflection) => {
    cleanUrl({ [row.key]: row.param as Param<unknown> }, { malformed: 'reset' }, strategy)
  }

  return (
    <section id="section-reflection" className="section">
      <h2>URL reflection (useParamReflection)</h2>
      <p className="section-intro">
        The page reading its own URL back: every param it has mounted, what the
        current URL decodes to, and whether that value is canonical, stale (valid,
        but not as the param would write it), redundant (the default, written out),
        or malformed (unreadable, so the default). Built entirely from the public
        reflection API.
      </p>
      <label className="reflection-library-toggle">
        <input type="checkbox" checked={library} onChange={e => setLibrary(e.target.checked)} />
        {' '}Mount a library (<code>owner: 'demo-lib'</code>) whose <code>t</code> collides with the app's
      </label>
      {library && <DemoLibrary />}
      <table className="reflection-table">
        <thead>
          <tr><th>Param</th><th>Key</th><th>Value</th><th>State</th><th></th></tr>
        </thead>
        <tbody>
          {sorted.map(row => (
            <tr
              key={`${row.strategy}:${row.key}`}
              onMouseEnter={() => onHoverKey(row.keys)}
              onMouseLeave={() => onHoverKey(null)}
            >
              <td>
                <span className="reflection-label">
                  {row.label ?? row.key}
                  {row.owner !== undefined && <span className="reflection-owner">{row.owner}</span>}
                </span>
                {typeof row.description === 'string' && (
                  <span className="reflection-desc">{row.description}</span>
                )}
              </td>
              <td>
                <code>{row.liveKey ?? row.key}</code>
                {row.conflicts?.map(c => (
                  <span key={c.key} className="reflection-conflict">
                    {c.owners.map(ownerName).join(' + ')} share <code>{c.key}</code>
                  </span>
                ))}
              </td>
              <td className={row.atDefault ? 'reflection-default' : ''}>
                {/* The value's label (`describe.values`) in a tooltip: inline, it would
                    resize the column as the spy writes `?s=`, reflowing the page. */}
                {row.valueLabel !== undefined && row.valueLabel !== formatValue(row.value)
                  ? <Tooltip title={row.valueLabel} arrow><span className="reflection-labeled">{formatValue(row.value)}</span></Tooltip>
                  : formatValue(row.value)}
                {row.atDefault && <span className="reflection-tag"> default</span>}
              </td>
              <td>
                <span className={`reflection-state reflection-state-${stateOf(row)}`}>{stateOf(row)}</span>
              </td>
              <td>
                {stateOf(row) === 'stale' && (
                  <button className="reflection-normalize" onClick={() => normalize(row)}>
                    normalize → <code>{row.canonical}</code>
                  </button>
                )}
                {stateOf(row) === 'redundant' && (
                  <button className="reflection-normalize" onClick={() => normalize(row)}>
                    remove <code>{row.liveKey ?? row.key}={row.raw}</code>
                  </button>
                )}
                {row.state === 'malformed' && (
                  <button className="reflection-normalize" onClick={() => reset(row)}>
                    reset (drop <code>{row.raw}</code>)
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {unknown.length > 0 && (
        <div className="reflection-unknown">
          <strong>Not recognized:</strong>{' '}
          {unknown.map((u, i) => (
            <span key={u.key}>{i > 0 ? ' ' : ''}<code>{u.key}={u.raw}</code></span>
          ))}
        </div>
      )}
    </section>
  )
}
