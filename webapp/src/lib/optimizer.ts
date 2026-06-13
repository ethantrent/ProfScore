import { Course, Section, TimeBlock } from '../components/CourseEntry';

export interface OptimizedSchedule {
  id: string;
  sections: Section[];
  averageRating: number;
  score: number; // Combines rating, gaps, etc.
  professorDetails: Record<string, any>;
}

// Helper to convert "HH:mm" to minutes since midnight
function timeToMinutes(time: string): number {
  if (!time) return 0;
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

// Check if two sections overlap in time
function doSectionsOverlap(s1: Section, s2: Section): boolean {
  for (const t1 of s1.times) {
    for (const t2 of s2.times) {
      const commonDays = t1.days.filter(d => t2.days.includes(d));
      if (commonDays.length === 0) continue;

      const start1 = timeToMinutes(t1.startTime);
      const end1 = timeToMinutes(t1.endTime);
      const start2 = timeToMinutes(t2.startTime);
      const end2 = timeToMinutes(t2.endTime);

      if (start1 < end2 && start2 < end1) {
        return true; // Overlap found
      }
    }
  }
  return false;
}

// Generate all valid schedule combinations (Cartesian product with overlap filtering)
export function generateValidSchedules(courses: Course[]): Section[][] {
  if (courses.length === 0) return [];
  
  let validCombinations: Section[][] = [[]];

  for (const course of courses) {
    if (course.sections.length === 0) continue;
    
    const newCombinations: Section[][] = [];

    for (const combination of validCombinations) {
      for (const section of course.sections) {
        // Check if this section overlaps with any already in the combination
        const hasOverlap = combination.some(existingSec => doSectionsOverlap(existingSec, section));
        
        if (!hasOverlap) {
          newCombinations.push([...combination, section]);
        }
      }
    }
    
    validCombinations = newCombinations;
  }

  // Filter out combinations that don't include all courses
  // (In case a course had no valid sections to append)
  const expectedLength = courses.filter(c => c.sections.length > 0).length;
  return validCombinations.filter(c => c.length === expectedLength);
}

// Fetch all professor ratings and score the schedules
export async function optimizeSchedules(
  schoolName: string,
  courses: Course[]
): Promise<OptimizedSchedule[]> {
  const validSchedules = generateValidSchedules(courses);
  if (validSchedules.length === 0) return [];

  // 1. Gather all unique professor names
  const uniqueProfessors = new Set<string>();
  for (const course of courses) {
    for (const section of course.sections) {
      if (section.professorName) {
        uniqueProfessors.add(section.professorName);
      }
    }
  }

  // 2. Fetch ratings from local API
  const profData: Record<string, any> = {};
  
  // We fetch them in parallel to save time
  await Promise.all(
    Array.from(uniqueProfessors).map(async (profName) => {
      try {
        const url = `http://localhost:3001/api/professors/search?name=${encodeURIComponent(profName)}&school=${encodeURIComponent(schoolName)}`;
        const res = await fetch(url);
        if (res.ok) {
          const data = await res.json();
          profData[profName] = data;
        }
      } catch (err) {
        console.error(`Failed to fetch rating for ${profName}`, err);
      }
    })
  );

  // 3. Score and sort the schedules
  const scoredSchedules: OptimizedSchedule[] = validSchedules.map((combo, index) => {
    let totalRating = 0;
    let validRatingsCount = 0;

    for (const sec of combo) {
      const data = profData[sec.professorName];
      if (data && data.found && data.rating > 0) {
        totalRating += data.rating;
        validRatingsCount++;
      }
    }

    const averageRating = validRatingsCount > 0 ? totalRating / validRatingsCount : 0;

    // TODO: We could add gap minimization logic to 'score' here
    const score = averageRating;

    return {
      id: `sched-${index}`,
      sections: combo,
      averageRating,
      score,
      professorDetails: profData,
    };
  });

  // Sort descending by score
  scoredSchedules.sort((a, b) => b.score - a.score);

  return scoredSchedules;
}
