'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { NAV, SCHOOL } from '../lib/school';

export default function Header() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="topbar">
        <div className="topbar-inner">
          <span>{SCHOOL.address}</span>
          <span>
            <a href={`mailto:${SCHOOL.email}`}>{SCHOOL.email}</a>
            {' · '}
            <Link href="/portal">Secured office</Link>
          </span>
        </div>
      </div>
      <header className="site-header">
        <div className="nav-inner">
          <Link className="site-brand" href="/" onClick={() => setOpen(false)}>
            <span className="crest">GB</span>
            <span>
              <b>{SCHOOL.short}</b>
              <small>{SCHOOL.mottoEn}</small>
            </span>
          </Link>
          <button className="menu-btn" type="button" onClick={() => setOpen((v) => !v)} aria-label="Menu">
            {open ? 'Close' : 'Menu'}
          </button>
          <nav className={'nav-links' + (open ? ' open' : '')}>
            {NAV.map(([href, label]) => (
              <Link
                key={href}
                href={href}
                className={path === href ? 'on' : ''}
                onClick={() => setOpen(false)}
              >
                {label}
              </Link>
            ))}
            <Link className="nav-cta" href="/admissions" onClick={() => setOpen(false)}>Apply</Link>
          </nav>
        </div>
      </header>
    </>
  );
}
