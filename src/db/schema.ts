import { relations } from 'drizzle-orm';
import {
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const savedArticles = pgTable(
  'saved_articles',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    articleId: text('article_id').notNull(),
    title: text('title').notNull(),
    source: text('source'),
    category: text('category'),
    url: text('url'),
    imageUrl: text('image_url'),
    summary: text('summary'),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [
    uniqueIndex('saved_articles_user_article_idx').on(
      table.userId,
      table.articleId,
    ),
  ],
);

export const usersRelations = relations(users, ({ many }) => ({
  savedArticles: many(savedArticles),
}));

export const savedArticlesRelations = relations(savedArticles, ({ one }) => ({
  user: one(users, {
    fields: [savedArticles.userId],
    references: [users.id],
  }),
}));
