'use client';

import { useState } from 'react';
import { optimizeSchedules, OptimizedSchedule } from '../lib/optimizer';
import { Course } from './CourseEntry';
import styles from './ScheduleOptimizer.module.css';

interface Props {
  schoolName: string;
  courses: Course[];
}

export default function ScheduleOptimizerUI({ schoolName, courses }: Props) {
  const [schedules, setSchedules] = useState<OptimizedSchedule[]>([]);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [hasRun, setHasRun] = useState(false);

  const handleOptimize = async () => {
    setIsOptimizing(true);
    setHasRun(true);
    try {
      const results = await optimizeSchedules(schoolName, courses);
      setSchedules(results);
    } catch (err) {
      console.error(err);
    } finally {
      setIsOptimizing(false);
    }
  };

  const getRatingColor = (rating: number) => {
    if (rating === 0) return 'var(--text-muted)';
    if (rating >= 4.0) return 'var(--rating-high)';
    if (rating >= 3.0) return 'var(--rating-mid)';
    return 'var(--rating-low)';
  };

  return (
    <div className={styles.wrapper}>
      <button 
        className={styles.btnOptimize} 
        onClick={handleOptimize}
        disabled={isOptimizing || courses.length === 0}
      >
        {isOptimizing ? 'Optimizing...' : 'Generate Optimal Schedules ✨'}
      </button>

      {hasRun && !isOptimizing && schedules.length === 0 && (
        <div className={styles.emptyState}>
          No valid schedules found. You may have overlapping mandatory sections.
        </div>
      )}

      {schedules.length > 0 && (
        <div className={styles.resultsHeader}>
          <h3>Found {schedules.length} Valid Combinations</h3>
          <p className="text-muted">Ranked by Average Professor Rating</p>
        </div>
      )}

      <div className={styles.scheduleList}>
        {schedules.map((sched, index) => (
          <div key={sched.id} className={`${styles.scheduleCard} glass-panel`}>
            <div className={styles.cardHeader}>
              <div className={styles.rankBadge}>Option #{index + 1}</div>
              <div className={styles.scoreBadge} style={{ color: getRatingColor(sched.averageRating) }}>
                {sched.averageRating > 0 ? `${sched.averageRating.toFixed(2)} Avg` : 'No Ratings'}
              </div>
            </div>

            <div className={styles.sectionGrid}>
              {sched.sections.map(sec => {
                const profInfo = sched.professorDetails[sec.professorName];
                const rating = profInfo?.found ? profInfo.rating : 0;
                
                return (
                  <div key={sec.id} className={styles.sectionBlock}>
                    <div className={styles.secTitle}>
                      Section {sec.sectionNumber}
                    </div>
                    <div className={styles.profLine}>
                      {sec.professorName || 'TBA'}
                      {rating > 0 && (
                        <span 
                          className={styles.profRating}
                          style={{ color: getRatingColor(rating), background: `${getRatingColor(rating)}22` }}
                        >
                          {rating.toFixed(1)}
                        </span>
                      )}
                    </div>
                    <div className={styles.timeLine}>
                      {sec.times[0]?.days.join('')} {sec.times[0]?.startTime}-{sec.times[0]?.endTime}
                    </div>
                  </div>
                );
              })}
            </div>
            
            {/* Calendar Placeholder */}
            <div className={styles.calendarPlaceholder}>
              Weekly Calendar View
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
