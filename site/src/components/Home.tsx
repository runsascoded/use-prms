import {
  useUrlState,
  useUrlStates,
  useMultiUrlState,
  useUrlAlias,
  boolParam,
  stringParam,
  intParam,
  floatParam,
  enumParam,
  stringsParam,
  paginationParam,
  codeParam,
  codesParam,
  multiStringParam,
  multiIntParam,
  flagPackParam,
  datesParam,
} from 'use-prms'
import type { Param } from 'use-prms'

const mpAliasParam: Param<string | undefined> = {
  encode: v => v ? v.slice(3) : undefined,
  decode: v => v ? `mp-${v}` : undefined,
}

export const elvisFlagsParam = flagPackParam({
  Z: true,
  H: true,
  A: true,
  C: true,
  L: true,
  E: true,
})
export type ElvisFlags = ReturnType<typeof elvisFlagsParam.decode>
import {
  ParamsDemo,
  Theme, themes,
  Metric, metrics,
  Region, regions, regionCodes, dayTypesParam, boroughOrderParam, boroughCodeOrderParam,
} from './ParamsDemo'

export function Home() {
  const [enabled, setEnabled] = useUrlState('e', boolParam)
  const [name, setName] = useUrlState('n', stringParam())
  const [count, setCount] = useUrlState('c', intParam(0))
  const [ratio, setRatio] = useUrlState('r', floatParam(1.0))
  const [theme, setTheme] = useUrlState('t', enumParam<Theme>('light', themes))
  const [tags, setTags] = useUrlState('tags', stringsParam([], ' '))
  const [page, setPage] = useUrlState('p', paginationParam(20, [10, 20, 50, 100]))
  const [metric, setMetric] = useUrlState('y', codeParam<Metric>('Rides', metrics))
  const [selectedRegions, setSelectedRegions] = useUrlState('rg', codesParam<Region>([...regions], regionCodes))
  const [selectedDayTypes, setSelectedDayTypes] = useUrlState('dy', dayTypesParam)
  const [boroughOrder, setBoroughOrder] = useUrlState('o', boroughOrderParam)
  const [boroughCodeOrder, setBoroughCodeOrder] = useUrlState('oc', boroughCodeOrderParam)
  const [multiTags, setMultiTags] = useMultiUrlState('tag', multiStringParam())
  const [multiIds, setMultiIds] = useMultiUrlState('id', multiIntParam())
  const { values: batch, setValues: setBatch } = useUrlStates({
    bx: intParam(0),
    by: intParam(0),
  })
  const [materialId, setMaterialId] = useUrlAlias<string>({
    keys: ['m', 'mp'] as const,
    params: { m: stringParam(), mp: mpAliasParam },
    merge: ({ m, mp }) => {
      if (m && mp && m !== mp) return new Error(`m=${m} conflicts with mp=${mp}`)
      return m ?? mp
    },
  })
  const [flags, setFlags] = useUrlState('_', elvisFlagsParam)
  const [dates, setDates] = useUrlState('dates', datesParam())

  return (
    <ParamsDemo
      mode="query"
      enabled={enabled} setEnabled={setEnabled}
      name={name} setName={setName}
      count={count} setCount={setCount}
      ratio={ratio} setRatio={setRatio}
      theme={theme} setTheme={setTheme}
      tags={tags} setTags={setTags}
      page={page} setPage={setPage}
      metric={metric} setMetric={setMetric}
      selectedRegions={selectedRegions} setSelectedRegions={setSelectedRegions}
      selectedDayTypes={selectedDayTypes} setSelectedDayTypes={setSelectedDayTypes}
      boroughOrder={boroughOrder} setBoroughOrder={setBoroughOrder}
      boroughCodeOrder={boroughCodeOrder} setBoroughCodeOrder={setBoroughCodeOrder}
      multiTags={multiTags} setMultiTags={setMultiTags}
      multiIds={multiIds} setMultiIds={setMultiIds}
      batch={batch} setBatch={setBatch}
      materialId={materialId} setMaterialId={setMaterialId}
      flags={flags} setFlags={setFlags}
      dates={dates} setDates={setDates}
      useUrlState={useUrlState}
    />
  )
}
