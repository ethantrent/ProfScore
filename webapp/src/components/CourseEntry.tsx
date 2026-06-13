'use client';

import { useState } from 'react';
import styles from './CourseEntry.module.css';

export interface TimeBlock {
  days: string[];
  startTime: string; // HH:mm format
  endTime: string;   // HH:mm format
}

export interface Section {
  id: string;
  sectionNumber: string;
  professorName: string;
  times: TimeBlock[];
}

export interface Course {
  id: string;
  name: string;
  sections: Section[];
}

interface CourseEntryProps {
  courses: Course[];
  onChange: (courses: Course[]) => void;
}

export default function CourseEntry({ courses, onChange }: CourseEntryProps) {
  const [newCourseName, setNewCourseName] = useState('');

  const addCourse = () => {
    if (!newCourseName.trim()) return;
    const newCourse: Course = {
      id: Math.random().toString(36).substring(7),
      name: newCourseName.trim(),
      sections: [],
    };
    onChange([...courses, newCourse]);
    setNewCourseName('');
  };

  const removeCourse = (courseId: string) => {
    onChange(courses.filter(c => c.id !== courseId));
  };

  const addSection = (courseId: string) => {
    const newSection: Section = {
      id: Math.random().toString(36).substring(7),
      sectionNumber: '',
      professorName: '',
      times: [{ days: [], startTime: '', endTime: '' }],
    };
    onChange(courses.map(c => {
      if (c.id === courseId) {
        return { ...c, sections: [...c.sections, newSection] };
      }
      return c;
    }));
  };

  const updateSection = (courseId: string, sectionId: string, updates: Partial<Section>) => {
    onChange(courses.map(c => {
      if (c.id === courseId) {
        return {
          ...c,
          sections: c.sections.map(s => s.id === sectionId ? { ...s, ...updates } : s),
        };
      }
      return c;
    }));
  };

  const removeSection = (courseId: string, sectionId: string) => {
    onChange(courses.map(c => {
      if (c.id === courseId) {
        return { ...c, sections: c.sections.filter(s => s.id !== sectionId) };
      }
      return c;
    }));
  };

  return (
    <div className={styles.wrapper}>
      {courses.map(course => (
        <div key={course.id} className={styles.courseCard}>
          <div className={styles.courseHeader}>
            <h3 className={styles.courseTitle}>{course.name}</h3>
            <button className={styles.btnDanger} onClick={() => removeCourse(course.id)}>
              Remove
            </button>
          </div>

          <div className={styles.sectionList}>
            {course.sections.map((section, index) => (
              <div key={section.id} className={styles.sectionRow}>
                <div className={styles.sectionHeader}>
                  <span className={styles.sectionBadge}>Section {index + 1}</span>
                  <button className={styles.btnGhost} onClick={() => removeSection(course.id, section.id)}>✕</button>
                </div>
                
                <div className={styles.inputGrid}>
                  <input
                    className={styles.input}
                    placeholder="Section # (e.g. 01)"
                    value={section.sectionNumber}
                    onChange={e => updateSection(course.id, section.id, { sectionNumber: e.target.value })}
                  />
                  <input
                    className={styles.input}
                    placeholder="Professor (e.g. John Smith)"
                    value={section.professorName}
                    onChange={e => updateSection(course.id, section.id, { professorName: e.target.value })}
                  />
                </div>
                
                {/* Simplified Time Entry for MVP */}
                <div className={styles.timeEntry}>
                  <input
                    className={styles.input}
                    placeholder="Days (e.g. MWF)"
                    value={section.times[0]?.days.join('') || ''}
                    onChange={e => {
                      const days = e.target.value.toUpperCase().split('').filter(c => 'UMTWRFS'.includes(c));
                      updateSection(course.id, section.id, { 
                        times: [{ ...section.times[0], days }] 
                      });
                    }}
                  />
                  <input
                    type="time"
                    className={styles.input}
                    value={section.times[0]?.startTime || ''}
                    onChange={e => updateSection(course.id, section.id, { 
                      times: [{ ...section.times[0], startTime: e.target.value }] 
                    })}
                  />
                  <span style={{ color: 'var(--text-muted)' }}>to</span>
                  <input
                    type="time"
                    className={styles.input}
                    value={section.times[0]?.endTime || ''}
                    onChange={e => updateSection(course.id, section.id, { 
                      times: [{ ...section.times[0], endTime: e.target.value }] 
                    })}
                  />
                </div>
              </div>
            ))}
          </div>

          <button className={styles.btnAddSection} onClick={() => addSection(course.id)}>
            + Add Section
          </button>
        </div>
      ))}

      <div className={styles.addCourseRow}>
        <input
          className={styles.input}
          placeholder="New Course Name (e.g. CS 101)"
          value={newCourseName}
          onChange={e => setNewCourseName(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && addCourse()}
        />
        <button className={styles.btnPrimary} onClick={addCourse}>
          Add Course
        </button>
      </div>
    </div>
  );
}
