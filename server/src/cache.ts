/**
 * ProfScore API — In-Memory LRU Cache
 *
 * Drop-in replacement for Redis. Implements the same get/set/del interface
 * so swapping to Redis later is a one-line change.
 *
 * Features:
 * - LRU eviction when max entries exceeded
 * - TTL-based expiration
 * - Cache stats (hits, misses, size)
 * - Namespace support (prefixed keys)
 */

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export interface CacheOptions {
  maxEntries?: number;
  defaultTtlMs?: number;
}

export interface CacheStats {
  entries: number;
  hits: number;
  misses: number;
  hitRate: string;
  maxEntries: number;
}

export class MemoryCache {
  private store: Map<string, CacheEntry<any>> = new Map();
  private maxEntries: number;
  private defaultTtlMs: number;
  private hits = 0;
  private misses = 0;

  constructor(options: CacheOptions = {}) {
    this.maxEntries = options.maxEntries ?? 5000;
    this.defaultTtlMs = options.defaultTtlMs ?? 24 * 60 * 60 * 1000;
  }

  /**
   * Get a value from cache. Returns null if not found or expired.
   */
  get<T>(key: string): T | null {
    const entry = this.store.get(key);

    if (!entry) {
      this.misses++;
      return null;
    }

    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      this.misses++;
      return null;
    }

    this.hits++;

    // Move to end for LRU (Map maintains insertion order)
    this.store.delete(key);
    this.store.set(key, entry);

    return entry.value as T;
  }

  /**
   * Set a value in cache with optional TTL override.
   */
  set<T>(key: string, value: T, ttlMs?: number): void {
    // Evict oldest entries if at capacity
    if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }

    this.store.set(key, {
      value,
      expiresAt: Date.now() + (ttlMs ?? this.defaultTtlMs),
    });
  }

  /**
   * Delete a specific key.
   */
  del(key: string): boolean {
    return this.store.delete(key);
  }

  /**
   * Delete all keys matching a prefix.
   */
  delByPrefix(prefix: string): number {
    let count = 0;
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
        count++;
      }
    }
    return count;
  }

  /**
   * Check if a key exists and is not expired.
   */
  has(key: string): boolean {
    const entry = this.store.get(key);
    if (!entry) return false;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return false;
    }
    return true;
  }

  /**
   * Clear all entries.
   */
  clear(): number {
    const count = this.store.size;
    this.store.clear();
    return count;
  }

  /**
   * Remove expired entries (garbage collection).
   */
  prune(): number {
    const now = Date.now();
    let pruned = 0;
    for (const [key, entry] of this.store) {
      if (now > entry.expiresAt) {
        this.store.delete(key);
        pruned++;
      }
    }
    return pruned;
  }

  /**
   * Get cache statistics.
   */
  stats(): CacheStats {
    const total = this.hits + this.misses;
    return {
      entries: this.store.size,
      hits: this.hits,
      misses: this.misses,
      hitRate: total > 0 ? `${((this.hits / total) * 100).toFixed(1)}%` : 'N/A',
      maxEntries: this.maxEntries,
    };
  }

  /**
   * Get or set pattern — fetch from cache or compute and store.
   */
  async getOrSet<T>(
    key: string,
    factory: () => Promise<T>,
    ttlMs?: number,
  ): Promise<T> {
    const cached = this.get<T>(key);
    if (cached !== null) return cached;

    const value = await factory();
    this.set(key, value, ttlMs);
    return value;
  }
}

// Singleton instance
export const cache = new MemoryCache({
  maxEntries: 10_000,
  defaultTtlMs: 24 * 60 * 60 * 1000, // 24 hours
});
