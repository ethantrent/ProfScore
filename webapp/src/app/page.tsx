'use client';

import { useState } from 'react';
import styles from './page.module.css';
import UniversitySelector from '../components/UniversitySelector';
import CourseEntry, { Course } from '../components/CourseEntry';
import ScheduleOptimizerUI from '../components/ScheduleOptimizerUI';

export default function Home() {
  const [selectedSchool, setSelectedSchool] = useState<any>(null);
  const [courses, setCourses] = useState<Course[]>([]);

  return (
    <div className={styles.container}>
      <header className={`${styles.hero} animate-fade-in`}>
        <h1 className={styles.title}>
          Build the <span className={styles.highlight}>Perfect Schedule</span>
        </h1>
        <p className={styles.subtitle}>
          Stop guessing. We generate the optimal schedule combinations based on RateMyProfessors ratings, minimizing gaps and maximizing your GPA.
        </p>
      </header>

      <section className={`${styles.builder} animate-fade-in`}>
        <div className={`${styles.panel} glass-panel`}>
          <h2>1. Select University</h2>
          {selectedSchool ? (
            <div className={styles.selectedSchoolCard}>
              <div>
                <div style={{ fontWeight: 600, fontSize: '1.1rem' }}>{selectedSchool.name}</div>
                <div className="text-muted" style={{ fontSize: '0.9rem' }}>{selectedSchool.city}, {selectedSchool.state}</div>
              </div>
              <button 
                className={styles.btnSecondary}
                onClick={() => setSelectedSchool(null)}
              >
                Change
              </button>
            </div>
          ) : (
            <UniversitySelector onSelect={setSelectedSchool} />
          )}
        </div>

        <div 
          className={`${styles.panel} glass-panel`} 
          style={{ 
            opacity: selectedSchool ? 1 : 0.5, 
            pointerEvents: selectedSchool ? 'auto' : 'none',
            transition: 'opacity 0.3s'
          }}
        >
          <h2>2. Add Courses</h2>
          {!selectedSchool ? (
            <p className="text-muted">Select a university first.</p>
          ) : (
            <>
              <CourseEntry courses={courses} onChange={setCourses} />
              
              <ScheduleOptimizerUI 
                schoolName={selectedSchool.name} 
                courses={courses} 
              />
            </>
          )}
        </div>
      </section>
    </div>
  );
}
