'use client';

import { useState, useEffect, useRef } from 'react';
import styles from './UniversitySelector.module.css';

interface School {
  id: string;
  name: string;
  city: string;
  state: string;
}

interface UniversitySelectorProps {
  onSelect: (school: School) => void;
}

export default function UniversitySelector({ onSelect }: UniversitySelectorProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<School[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Click outside to close dropdown
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const fetchSchools = async () => {
      if (query.length < 2) {
        setResults([]);
        setIsOpen(false);
        return;
      }

      setIsLoading(true);
      try {
        const res = await fetch(`http://localhost:3001/api/schools?q=${encodeURIComponent(query)}`);
        if (!res.ok) throw new Error('API error');
        const data = await res.json();
        setResults(data.results || []);
        setIsOpen(true);
      } catch (err) {
        console.error('Failed to fetch schools:', err);
      } finally {
        setIsLoading(false);
      }
    };

    const debounce = setTimeout(fetchSchools, 300);
    return () => clearTimeout(debounce);
  }, [query]);

  const handleSelect = (school: School) => {
    setQuery(school.name);
    setIsOpen(false);
    onSelect(school);
  };

  return (
    <div className={styles.wrapper} ref={wrapperRef}>
      <div className={styles.inputWrapper}>
        <span className={styles.searchIcon}>🔍</span>
        <input
          type="text"
          className={styles.input}
          placeholder="e.g. Brigham Young University"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => query.length >= 2 && setIsOpen(true)}
        />
        {isLoading && <span className={styles.spinner}></span>}
      </div>

      {isOpen && results.length > 0 && (
        <ul className={`${styles.dropdown} glass-panel`}>
          {results.map((school) => (
            <li 
              key={school.id} 
              className={styles.dropdownItem}
              onClick={() => handleSelect(school)}
            >
              <div className={styles.schoolName}>{school.name}</div>
              <div className={styles.schoolLocation}>{school.city}, {school.state}</div>
            </li>
          ))}
        </ul>
      )}
      
      {isOpen && !isLoading && results.length === 0 && query.length >= 2 && (
        <div className={`${styles.dropdown} glass-panel ${styles.emptyState}`}>
          No universities found for "{query}"
        </div>
      )}
    </div>
  );
}
