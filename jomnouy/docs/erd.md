# Jomnouy Entity-Relationship Diagram (Milestone M2)

This document describes the relational data model for the Jomnouy community board, covering the 5 core entities: **User**, **Post**, **Comment**, **Report**, and **Pin**.

---

## 1. Mermaid ER Diagram

```mermaid
erDiagram
    User ||--o{ Post : "authors (1-N)"
    User ||--o{ Comment : "writes (1-N)"
    User ||--o{ Report : "submits (1-N)"
    Post ||--o{ Comment : "has (1-N)"
    Post |o--o{ Report : "targeted by (1-N, nullable)"
    Comment |o--o{ Report : "targeted by (1-N, nullable)"
    User ||--o{ Pin : "creates (1-N)"
    Post ||--o{ Pin : "referenced by (1-N)"

    User {
        int id PK "Unique identifier"
        string name "Display name"
    }

    Post {
        int id PK "Unique identifier"
        int userId FK "Author user ID"
        string authorName "Author display name"
        string title "Title (3-100 characters)"
        string content "Body description"
        string category "Question | Help | Rent | Sell"
        boolean isClosed "Status flag for Help requests"
        string createdAt "ISO 8601 timestamp"
    }

    Comment {
        int id PK "Unique identifier"
        int postId FK "Parent post ID"
        int userId FK "Author user ID"
        string authorName "Author display name"
        string content "Comment body"
    }

    Report {
        int id PK "Unique identifier"
        int reporterId FK "User who submitted report"
        string reason "Reason for reporting"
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
```

---

## 2. Relationship Cardinalities and Reasons

Each relationship in the database is defined with its cardinality and a clear one-line justification:

1. **User to Post (1-N):** One user can publish many posts, but each post belongs to exactly one author user.
2. **User to Comment (1-N):** One user can write many comments, but each comment is written by exactly one author user.
3. **Post to Comment (1-N):** One post can have many comments, but each comment belongs to exactly one parent post.
4. **User to Report (1-N):** One user can file many moderation reports, but each report is submitted by exactly one reporter user.
5. **Post to Report (1-N, nullable):** One post can be targeted by multiple reports, while each post report points to at most one post (`postId` is nullable when a comment is reported).
6. **Comment to Report (1-N, nullable):** One comment can be targeted by multiple reports, while each comment report points to at most one comment (`commentId` is nullable when a post is reported).
7. **User to Post via Pin (N-N):** One user can pin many favorite posts to their profile, and one post can be pinned by many different users.

---

## 3. Join Table: `Pin`

The entity **`Pin`** is the **join table** (also called a junction table or bridge table) that resolves the **N-N (Many-to-Many)** relationship between `User` and `Post`.

### Why a join table is used:
- In relational databases (PostgreSQL/Prisma), a direct N-N relationship cannot store foreign key lists inside a single column without violating First Normal Form (1NF).
- `Pin` breaks the N-N relationship into two clean 1-N relationships:
  - `User` has many `Pins` (1-N)
  - `Post` has many `Pins` (1-N)
- A composite unique constraint on `(userId, postId)` guarantees that a user cannot pin the exact same post more than once.
- When a post or a user is deleted, their associated pin records can be cascaded and deleted automatically.

---

## 4. Nullable Foreign Keys in `Report`

A report can flag either an offensive post OR an offensive comment:
- `postId` is an integer foreign key referencing `Post(id)` that is `NULL` when reporting a comment.
- `commentId` is an integer foreign key referencing `Comment(id)` that is `NULL` when reporting a post.

Using two nullable foreign keys preserves real relational database integrity (enabling PostgreSQL foreign key constraints and `ON DELETE CASCADE / SET NULL`) while avoiding unstructured polymorphic string IDs (`targetType` / `targetId`).

