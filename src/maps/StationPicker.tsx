import { useEffect, useId, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { getStation, searchStations } from '../transit'
import type { Station } from '../transit'
import { getMapCopy, getStationLabel } from './copy'

interface StationPickerProps {
  label: string
  value: string
  exclude?: string
  arabic: boolean
  allowInactive?: boolean
  onSelect: (id: string) => void
}

export function StationPicker({ label, value, exclude, arabic, allowInactive = false, onSelect }: StationPickerProps) {
  const copy = getMapCopy(arabic)
  const fieldId = useId()
  const listId = `${fieldId}-options`
  const selected = getStation(value)
  const [query, setQuery] = useState(selected ? getStationLabel(selected, arabic) : '')
  const [expanded, setExpanded] = useState(false)
  const [active, setActive] = useState(-1)
  const matches = expanded ? searchStations(query)
    .filter((station) => station.id !== exclude)
    .slice(0, 10) : []

  useEffect(() => {
    setQuery(selected ? getStationLabel(selected, arabic) : '')
  }, [selected, arabic])

  function canChoose(station: Station) {
    return allowInactive || station.status === 'open'
  }

  function choose(station: Station) {
    if (!canChoose(station)) return
    setQuery(getStationLabel(station, arabic))
    setExpanded(false)
    setActive(-1)
    onSelect(station.id)
  }

  function handleKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      setExpanded(false)
      setActive(-1)
      setQuery(selected ? getStationLabel(selected, arabic) : '')
      return
    }

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      setExpanded(true)
      const indexes = matches.flatMap((station, index) => canChoose(station) ? [index] : [])
      if (!indexes.length) return
      const direction = event.key === 'ArrowDown' ? 1 : -1
      const current = indexes.indexOf(active)
      const next = current === -1
        ? (direction === 1 ? 0 : indexes.length - 1)
        : (current + direction + indexes.length) % indexes.length
      setActive(indexes[next])
      return
    }

    if (event.key === 'Enter' && expanded) {
      const station = matches[active] ?? matches.find(canChoose)
      event.preventDefault()
      if (station) choose(station)
    }
  }

  return (
    <div className="station-picker">
      <label htmlFor={fieldId}>{label}</label>
      <input
        id={fieldId}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-controls={listId}
        aria-expanded={expanded}
        aria-activedescendant={expanded && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        dir="auto"
        placeholder={copy.stationSearch}
        value={query}
        onFocus={() => {
          setExpanded(true)
          if (selected) {
            setQuery('')
          }
        }}
        onClick={() => {
          if (!expanded) {
            setQuery('')
            setExpanded(true)
          }
        }}
        onBlur={() => {
          setExpanded(false)
          setActive(-1)
          setQuery(selected ? getStationLabel(selected, arabic) : '')
        }}
        onChange={(event) => {
          setQuery(event.currentTarget.value)
          setExpanded(true)
          setActive(-1)
        }}
        onKeyDown={handleKey}
      />
      <ul id={listId} role="listbox" aria-label={`${label} ${copy.matches}`} hidden={!expanded}>
        {matches.map((station, index) => (
          <li
            id={`${listId}-${index}`}
            key={station.id}
            role="option"
            aria-selected={active === index}
            aria-disabled={!canChoose(station) || undefined}
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => choose(station)}
            onMouseMove={() => setActive(canChoose(station) ? index : -1)}
          >
            <span>{getStationLabel(station, arabic)}</span>
            <small lang={arabic ? 'en' : 'ar'} dir={arabic ? 'ltr' : 'rtl'}>{arabic ? station.name : station.nameAr}</small>
            {station.status !== 'open' && <span className="station-availability">{station.status === 'suspended' ? copy.suspended : copy.planned}</span>}
          </li>
        ))}
        {expanded && !matches.length && <li role="presentation">{copy.noMatches}</li>}
      </ul>
    </div>
  )
}
