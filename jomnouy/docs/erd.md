# Jomnouy Entity-Relationship Diagram

This document describes the relational data model for the Jomnouy community board, covering the core entities: **User**, **Post**, **PostImage**, **Comment**, **CommentImage**, **Report**, **Pin**, and **Notification**.

---

## 1. Mermaid ER Diagram

```mermaid
erDiagram
    User ||--o{ Post : "authors (1-N)"
    Post ||--o{ PostImage : "has images (1-N, cascade)"
    User ||--o{ Comment : "writes (1-N)"
    User ||--o{ Report : "submits (1-N)"
    Post ||--o{ Comment : "has (1-N)"
    Comment ||--o{ CommentImage : "has images (1-N, cascade)"
    Comment |o--o{ Comment : "has replies (1-N, nullable)"
    Post |o--o{ Report : "targeted by (1-N, nullable)"
    Comment |o--o{ Report : "targeted by (1-N, nullable)"
    User ||--o{ Pin : "creates (1-N)"
    Post ||--o{ Pin : "referenced by (1-N)"
    User ||--o{ Notification : "receives (1-N, cascade)"
    User |o--o{ Notification : "triggers (1-N, nullable set null)"
    Post |o--o{ Notification : "linked to (1-N, nullable cascade)"
    Comment |o--o{ Notification : "linked to (1-N, nullable cascade)"

    User {
        int id PK "Unique identifier"
        string email UK "Unique lowercase login email (never returned by API)"
        string username UK "Unique lowercase handle (3-20 chars: a-z, 0-9, _)"
        string displayName "Display name (not unique, 1-50 chars)"
        string phone UK "Nullable unique phone (private: returned only by /users/me)"
        string passwordHash "argon2 password hash (never returned by API)"
        string role "member | moderator"
        boolean isBanned "Default false (moderator ban flag)"
        string banReason "Nullable ban reason"
        string bannedAt "Nullable ISO timestamp"
    }

    Post {
        int id PK "Unique identifier"
        int userId FK "Author user ID"
        string title "Title (3-100 characters)"
        string content "Body description"
        string category "Question | Help | Rent | Sell"
        boolean isClosed "Status flag for Help/Rent/Sell"
        string createdAt "ISO 8601 timestamp"
    }

    PostImage {
        int id PK "Unique identifier"
        int postId FK "Parent post ID (ON DELETE CASCADE)"
        string url "Relative /uploads/<uuid>.<ext> path"
        int position "0-based display order"
        string createdAt "ISO 8601 timestamp"
    }

    Comment {
        int id PK "Unique identifier"
        int postId FK "Parent post ID"
        int userId FK "Author user ID"
        int parentId "FK, nullable - Parent comment ID for replies (CASCADE)"
        string content "Comment body"
        string imageUrl "Legacy nullable path (kept while CommentImage is adopted)"
    }

    CommentImage {
        int id PK "Unique identifier"
        int commentId FK "Parent comment ID (ON DELETE CASCADE)"
        string url "Relative /uploads/<uuid>.<ext> path"
        int position "0-based display order"
        string createdAt "ISO 8601 timestamp"
    }

    Report {
        int id PK "Unique identifier"
        int reporterId FK "User who submitted report"
        string reason "Spam | AI-generated | Other (legacy seeded text still loads)"
        string details "Nullable explanation (required 5-300 chars when reason is Other)"
        int postId "FK, nullable - Target post ID"
        int commentId "FK, nullable - Target comment ID"
        string status "pending | resolved | dismissed"
        string createdAt "ISO 8601 timestamp"
    }

    Pin {
        int id PK "Unique identifier"
        int userId FK "User who pinned post"
        int postId FK "Pinned post ID"
    }

    Notification {
        int id PK "Unique identifier"
        int userId FK "Recipient user ID (ON DELETE CASCADE)"
        string type "COMMENT_ON_POST | REPLY_TO_COMMENT | WARNING"
        int actorId "FK, nullable - Triggering user (SET NULL; null for WARNING)"
        int postId "FK, nullable - Target post ID (ON DELETE CASCADE)"
        int commentId "FK, nullable - Target comment ID (ON DELETE CASCADE)"
        string message "Nullable warning text"
        string readAt "Nullable ISO timestamp when read"
        string createdAt "ISO 8601 timestamp"
    }
```

---

## 2. Relationship Cardinalities and Reasons

Each relationship in the database is defined with its cardinality and a clear one-line justification:

1. **User to Post (1-N):** One user can publish many posts, but each post belongs to exactly one author user.
2. **Post to PostImage (1-N):** One post can have multiple ordered photos (up to `MAX_POST_IMAGES`, default `5`), while each `PostImage` row belongs to exactly one post (`ON DELETE CASCADE`).
3. **User to Comment (1-N):** One user can write many comments, but each comment is written by exactly one author user.
4. **Comment to CommentImage (1-N):** One comment or reply can have multiple ordered photos (up to `MAX_COMMENT_IMAGES`, default `3`), while each `CommentImage` row belongs to exactly one comment (`ON DELETE CASCADE`).
3. **Post to Comment (1-N):** One post can have many comments, but each comment belongs to exactly one parent post.
4. **Comment to Comment via `parentId` (1-N, nullable self-relation):** One comment can have many replies, while each reply belongs to at most one parent comment (`parentId` is `NULL` for top-level comments; deleting a parent cascades and deletes its replies).
5. **User to Report (1-N):** One user can file many moderation reports, but each report is submitted by exactly one reporter user.
6. **Post to Report (1-N, nullable):** One post can be targeted by multiple reports, while each post report points to at most one post (`postId` is nullable when a comment is reported).
7. **Comment to Report (1-N, nullable):** One comment can be targeted by multiple reports, while each comment report points to at most one comment (`commentId` is nullable when a post is reported).
8. **User to Post via Pin (N-N):** One user can pin many favorite posts to their profile, and one post can be pinned by many different users.

---

## 3. Authentication Fields, Unique `username` & Normalized Authors

- `User.email` has a **UNIQUE** index (`User_email_key`) and is stored lowercase for login. `User.passwordHash` stores an `argon2` hash (never plain text). Neither `email` nor `passwordHash` is ever returned by the API.
- `User.phone` is a nullable string with a **UNIQUE** index (`User_phone_key`): multiple users may have `NULL`, but no two users can share the same phone number. `phone` is private and is only returned by `GET /users/me` and `PATCH /users/me`.
- `User.username` has a **UNIQUE** index (`User_username_key`) and is stored lowercase (3–20 characters: letters, digits, and underscore), so every member has one unambiguous handle.
- `User.displayName` is **not unique** so multiple community members can share the same display name.
- Neither `Post` nor `Comment` stores a redundant `authorName` column; instead, the backend joins the `User` relation via `userId` and returns `author: { id, username, displayName }`.

---

## 4. Self-Relation on `Comment` (`parentId`)

- `Comment.parentId` is a nullable integer foreign key referencing `Comment(id)` with `ON DELETE CASCADE`.
- Top-level comments have `parentId = NULL`. Replies point to the parent comment's `id` on the **same post** (enforced by `CommentsService`).
- When a parent comment is deleted, PostgreSQL automatically cascades the deletion to all of its replies.

---

## 5. Join Table: `Pin`

The entity **`Pin`** is the **join table** (junction table) that resolves the **N-N (Many-to-Many)** relationship between `User` and `Post`.

- `Pin` breaks the N-N relationship into two clean 1-N relationships (`User` has many `Pins`, `Post` has many `Pins`).
- A composite unique constraint on `(userId, postId)` guarantees that a user cannot pin the same post more than once.
- When a post or a user is deleted, its pin records cascade and are deleted automatically.

---

## 6. Nullable Foreign Keys in `Report`

A report can flag either an offensive post OR an offensive comment:
- `postId` is an integer foreign key referencing `Post(id)` that is `NULL` when reporting a comment.
- `commentId` is an integer foreign key referencing `Comment(id)` that is `NULL` when reporting a post.

Using two nullable foreign keys preserves real relational database integrity (`ON DELETE CASCADE`) while avoiding unstructured polymorphic columns (`targetType` / `targetId`).

---

## 7. `Notification` Entity & Nullable Foreign Keys

In-app notifications are strictly for activity on a user's **own** posts/comments and moderator warnings (polling only, no sockets or email):
- `userId` (required, `ON DELETE CASCADE`): recipient who owns the notification.
- `actorId` (nullable, `ON DELETE SET NULL`): user who commented or replied; intentionally `NULL` for moderator `WARNING` notifications (so reporter/moderator identity is never exposed) and preserved as `NULL` if an actor's account is deleted.
- `postId` (nullable, `ON DELETE CASCADE`): linked post so deleting the post automatically removes its notifications.
- `commentId` (nullable, `ON DELETE CASCADE`): linked comment or reply so deleting the comment removes its notifications.
- Indexed on `(userId, readAt)` for fast unread counts and `(userId, createdAt)` for newest-first pagination.
