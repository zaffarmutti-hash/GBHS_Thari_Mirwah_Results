'use client';

import { useEffect, useState } from 'react';
import { haversineMeters, requestBrowserGeo } from '../lib/client-geo';

export default function GeofenceSettingsCard() {
  const [enabled, setEnabled] = useState(false);
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [radiusMeters, setRadiusMeters] = useState(250);
  const [scope, setScope] = useState('attendance');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [locBusy, setLocBusy] = useState(false);
  const [notice, setNotice] = useState({ type: '', text: '' });

  useEffect(() => {
    let cancelled = false;
    fetch('/api/geofence', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (cancelled || !d?.geofence) return;
        const g = d.geofence;
        setEnabled(Boolean(g.enabled));
        setLat(g.lat !== null && g.lat !== undefined ? String(g.lat) : '');
        setLng(g.lng !== null && g.lng !== undefined ? String(g.lng) : '');
        setRadiusMeters(Number(g.radiusMeters) || 250);
        setScope(g.scope || 'attendance');
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const captureSchoolGps = async () => {
    setLocBusy(true);
    setNotice({ type: '', text: '' });
    try {
      const geo = await requestBrowserGeo({ forceFresh: true });
      setLat(String(geo.lat));
      setLng(String(geo.lng));
      setNotice({
        type: 'ok',
        text: `Captured current GPS (${geo.lat}, ${geo.lng} · accuracy ±${geo.accuracy}m). Click "Save Geofence Settings" to apply.`,
      });
    } catch (err) {
      setNotice({ type: 'err', text: err.message });
    } finally {
      setLocBusy(false);
    }
  };

  const testCurrentDistance = async () => {
    if (lat === '' || lng === '') {
      setNotice({ type: 'err', text: 'Set or capture school campus Latitude & Longitude first.' });
      return;
    }
    setLocBusy(true);
    setNotice({ type: '', text: '' });
    try {
      const geo = await requestBrowserGeo({ forceFresh: true });
      const dist = Math.round(haversineMeters(Number(lat), Number(lng), geo.lat, geo.lng));
      const inside = dist <= Number(radiusMeters || 250) + Math.min(50, geo.accuracy || 0);
      setNotice({
        type: inside ? 'ok' : 'err',
        text: `Your device is currently ~${dist}m from the saved campus point (GPS accuracy ±${geo.accuracy}m) — ${
          inside ? 'INSIDE allowed radius' : `OUTSIDE ${radiusMeters}m radius`
        }.`,
      });
    } catch (err) {
      setNotice({ type: 'err', text: err.message });
    } finally {
      setLocBusy(false);
    }
  };

  const saveSettings = async (e) => {
    e.preventDefault();
    setNotice({ type: '', text: '' });
    setBusy(true);
    try {
      const res = await fetch('/api/geofence', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enabled,
          lat: lat === '' ? null : Number(lat),
          lng: lng === '' ? null : Number(lng),
          radiusMeters: Number(radiusMeters) || 250,
          scope,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Could not save geofence settings.');
      const g = body.geofence;
      setEnabled(Boolean(g.enabled));
      setLat(g.lat !== null ? String(g.lat) : '');
      setLng(g.lng !== null ? String(g.lng) : '');
      setRadiusMeters(g.radiusMeters);
      setScope(g.scope);
      setNotice({
        type: 'ok',
        text: g.enabled
          ? `Campus GPS Geofencing LOCKED (${g.radiusMeters}m radius · ${
              g.scope === 'both' ? 'Login + Attendance' : 'Exam Attendance'
            }).`
          : 'Campus GPS Geofencing saved (currently OFF).',
      });
    } catch (err) {
      setNotice({ type: 'err', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const hasCoords = lat !== '' && lng !== '' && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng));

  return (
    <form
      onSubmit={saveSettings}
      style={{
        display: 'grid',
        gap: 10,
        background: '#fff',
        padding: 18,
        borderRadius: 14,
        boxShadow: '0 2px 10px rgba(20,40,90,.08)',
        borderTop: '4px solid #d97706',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <b style={{ fontSize: 15, color: '#0b2447' }}>📍 Campus GPS Geofencing Lock</b>
        <span className={'chip ' + (enabled ? 'pass' : 'inc')}>
          {loading ? 'Loading…' : enabled ? `LOCKED (${radiusMeters}m)` : 'OFF'}
        </span>
      </div>

      <small style={{ color: '#5a6580', lineHeight: 1.45 }}>
        Restrict QR / Exam Attendance (and optionally Teacher PIN login) so teachers can only mark attendance when physically inside GBHS Thari Mirwah campus using their mobile browser GPS.{' '}
        <b>Office / Admin master login is never blocked by geofencing.</b>
      </small>

      <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, cursor: 'pointer', marginTop: 4 }}>
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)}
        />
        <span>Enable Campus GPS Geofence Lock</span>
      </label>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
        <label>
          Campus Latitude
          <input
            type="number"
            step="any"
            placeholder="e.g. 27.068500"
            style={{ width: '100%', marginTop: 4 }}
            value={lat}
            onChange={(e) => setLat(e.target.value)}
          />
        </label>
        <label>
          Campus Longitude
          <input
            type="number"
            step="any"
            placeholder="e.g. 68.404200"
            style={{ width: '100%', marginTop: 4 }}
            value={lng}
            onChange={(e) => setLng(e.target.value)}
          />
        </label>
        <label>
          Allowed Radius (meters)
          <input
            type="number"
            min="50"
            max="5000"
            step="10"
            style={{ width: '100%', marginTop: 4 }}
            value={radiusMeters}
            onChange={(e) => setRadiusMeters(e.target.value)}
          />
        </label>
      </div>

      <label>
        What to lock inside campus boundary
        <select
          style={{ width: '100%', marginTop: 4 }}
          value={scope}
          onChange={(e) => setScope(e.target.value)}
        >
          <option value="attendance">
            QR &amp; Exam Attendance marking only (Teachers can still view records from home)
          </option>
          <option value="both">
            Both Teacher / Subject PIN Sign-In AND Exam Attendance marking
          </option>
        </select>
      </label>

      <div className="row" style={{ marginBottom: 0 }}>
        <button type="button" onClick={captureSchoolGps} disabled={locBusy}>
          {locBusy ? 'Reading GPS…' : '📍 Capture Current School GPS'}
        </button>
        {hasCoords && (
          <>
            <button type="button" onClick={testCurrentDistance} disabled={locBusy}>
              📏 Test My Distance
            </button>
            <a
              href={`https://www.google.com/maps?q=${encodeURIComponent(`${lat},${lng}`)}`}
              target="_blank"
              rel="noreferrer"
              style={{ fontSize: 12.5, fontWeight: 600, color: '#19376d', alignSelf: 'center' }}
            >
              Open point in Google Maps ↗
            </a>
          </>
        )}
      </div>

      {notice.text && (
        <div className={notice.type === 'ok' ? 'sync synced' : 'warn'} style={{ justifySelf: 'start' }}>
          {notice.type === 'ok' ? `✓ ${notice.text}` : `⚠ ${notice.text}`}
        </div>
      )}

      <div className="row" style={{ marginBottom: 0 }}>
        <button className="pri" type="submit" disabled={busy || loading}>
          {busy ? 'Saving Geofence…' : 'Save Geofence Settings'}
        </button>
      </div>
    </form>
  );
}
