import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// Články blogu: src/content/blog/<slug>.md (spravuje se i přes /admin)
const blog = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/blog' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    perex: z.string().optional(),
    cover: z.string().optional(),
    slider: z.array(z.string()).default([]),
    views_start: z.number().default(0),
    folder: z.string().optional(),
    author: z.string().default('Roman Ságner'),
    tags: z.array(z.string()).default([]),
    draft: z.boolean().default(false),
  }),
});

export const collections = { blog };
