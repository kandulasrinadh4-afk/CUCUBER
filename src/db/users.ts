import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { savedArticles, users } from './schema.ts';

export interface SavedArticleInput {
  articleId: string;
  title: string;
  source?: string | null;
  category?: string | null;
  url?: string | null;
  imageUrl?: string | null;
  summary?: string | null;
}

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string | null,
) {
  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName ?? null,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          ...(displayName !== undefined ? { displayName } : {}),
          updatedAt: new Date(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', {
      cause: error,
    });
  }
}

export async function getSavedArticlesForFirebaseUid(uid: string) {
  try {
    return await db
      .select({
        id: savedArticles.id,
        articleId: savedArticles.articleId,
        title: savedArticles.title,
        source: savedArticles.source,
        category: savedArticles.category,
        url: savedArticles.url,
        imageUrl: savedArticles.imageUrl,
        summary: savedArticles.summary,
        createdAt: savedArticles.createdAt,
      })
      .from(savedArticles)
      .innerJoin(users, eq(savedArticles.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(savedArticles.createdAt));
  } catch (error) {
    console.error('Database saved articles fetch failed:', error);
    throw new Error('Database query failed. Please try again later.', {
      cause: error,
    });
  }
}

export async function saveArticleForFirebaseUid(
  uid: string,
  email: string,
  displayName: string | null | undefined,
  article: SavedArticleInput,
) {
  try {
    const user = await getOrCreateUser(uid, email, displayName);
    const result = await db
      .insert(savedArticles)
      .values({
        userId: user.id,
        articleId: article.articleId,
        title: article.title,
        source: article.source ?? null,
        category: article.category ?? null,
        url: article.url ?? null,
        imageUrl: article.imageUrl ?? null,
        summary: article.summary ?? null,
      })
      .onConflictDoUpdate({
        target: [savedArticles.userId, savedArticles.articleId],
        set: {
          title: article.title,
          source: article.source ?? null,
          category: article.category ?? null,
          url: article.url ?? null,
          imageUrl: article.imageUrl ?? null,
          summary: article.summary ?? null,
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database save article failed:', error);
    throw new Error('Database query failed. Please try again later.', {
      cause: error,
    });
  }
}

export async function removeSavedArticleForFirebaseUid(
  uid: string,
  articleId: string,
) {
  try {
    const [user] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.uid, uid));

    if (!user) return { deleted: false };

    const deleted = await db
      .delete(savedArticles)
      .where(
        and(
          eq(savedArticles.userId, user.id),
          eq(savedArticles.articleId, articleId),
        ),
      )
      .returning({ id: savedArticles.id });

    return { deleted: deleted.length > 0 };
  } catch (error) {
    console.error('Database remove saved article failed:', error);
    throw new Error('Database query failed. Please try again later.', {
      cause: error,
    });
  }
}
