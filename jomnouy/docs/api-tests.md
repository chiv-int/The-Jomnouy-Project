# Jomnouy API Test Suite (Milestone M2)

**Base URL:** `http://localhost:3000`  
**Original test date:** November 21, 2026  
**Test Client:** `curl.exe` on Windows PowerShell against live NestJS + PostgreSQL container.

**Revalidated:** December 2, 2026. All 16 status-code cases passed against the live API and PostgreSQL on temporary local ports. A temporary post was created and deleted for the DELETE checks; the original seed row counts were unchanged.

---

## 1. Summary Results Table

| # | Test Case / Description | HTTP Request | Expected Status | Actual Status | Result |
|---|---|---|---|---|---|
| 1 | List all posts | `GET /posts` | `200 OK` | `200 OK` | **PASS** |
| 2 | Get single post by ID | `GET /posts/1` | `200 OK` | `200 OK` | **PASS** |
| 3 | List all comments | `GET /comments` | `200 OK` | `200 OK` | **PASS** |
| 4 | Get single comment by ID | `GET /comments/1` | `200 OK` | `200 OK` | **PASS** |
| 5 | List all reports | `GET /reports` | `200 OK` | `200 OK` | **PASS** |
| 6 | Get single report by ID | `GET /reports/1` | `200 OK` | `200 OK` | **PASS** |
| 7 | Create a valid post | `POST /posts` | `201 Created` | `201 Created` | **PASS** |
| 8 | Reject post with empty title | `POST /posts` | `400 Bad Request` | `400 Bad Request` | **PASS** |
| 9 | Reject post with 2-char title | `POST /posts` | `400 Bad Request` | `400 Bad Request` | **PASS** |
| 10 | Reject post with invalid category | `POST /posts` | `400 Bad Request` | `400 Bad Request` | **PASS** |
| 11 | Reject report with both post & comment | `POST /reports` | `400 Bad Request` | `400 Bad Request` | **PASS** |
| 12 | Query non-existent post | `GET /posts/99999` | `404 Not Found` | `404 Not Found` | **PASS** |
| 13 | Query post with invalid ID parameter | `GET /posts/abc` | `400 Bad Request` | `400 Bad Request` | **PASS** |
| 14 | Update non-existent post | `PATCH /posts/99999` | `404 Not Found` | `404 Not Found` | **PASS** |
| 15 | Delete an existing post | `DELETE /posts/:id` | `204 No Content` | `204 No Content` | **PASS** |
| 16 | Delete the same post again | `DELETE /posts/:id` | `404 Not Found` | `404 Not Found` | **PASS** |

---

## 2. Detailed Test Executions & Actual Responses

### Test 1: `GET /posts`
- **Request:**
  ```bash
  curl.exe -i -s http://localhost:3000/posts
  ```
- **Response Status:** `HTTP/1.1 200 OK`
- **Response Body (Truncated preview of 12 posts):**
  ```json
  [
    {
      "id": 12,
      "userId": 1,
      "authorName": "Dara",
      "title": "Folding chairs for rent",
      "content": "Six chairs, good for small events.",
      "category": "Rent",
      "isClosed": false,
      "createdAt": "2026-10-25T09:00:00.000Z"
    },
    {
      "id": 11,
      "userId": 2,
      "authorName": "Sophea",
      "title": "Need a ride to the market",
      "content": "Sunday morning, can share the fuel cost.",
      "category": "Help",
      "isClosed": false,
      "createdAt": "2026-10-25T08:00:00.000Z"
    }
  ]
  ```

---

### Test 2: `GET /posts/1`
- **Request:**
  ```bash
  curl.exe -i -s http://localhost:3000/posts/1
  ```
- **Response Status:** `HTTP/1.1 200 OK`
- **Response Body:**
  ```json
  {
    "id": 1,
    "userId": 1,
    "authorName": "Dara",
    "title": "Study desk, barely used",
    "content": "Solid wood, 120 cm wide. Pickup only.",
    "category": "Sell",
    "isClosed": false,
    "createdAt": "2026-10-20T08:00:00.000Z"
  }
  ```

---

### Test 3: `GET /comments`
- **Request:**
  ```bash
  curl.exe -i -s http://localhost:3000/comments
  ```
- **Response Status:** `HTTP/1.1 200 OK`
- **Response Body:**
  ```json
  [
    {
      "id": 1,
      "postId": 2,
      "userId": 1,
      "authorName": "Dara",
      "content": "Try the front desk, they can set it up on the spot."
    },
    {
      "id": 2,
      "postId": 3,
      "userId": 2,
      "authorName": "Sophea",
      "content": "I can help on Saturday. What time?"
    },
    {
      "id": 3,
      "postId": 3,
      "userId": 1,
      "authorName": "Dara",
      "content": "Around 9 am, thank you!"
    },
    {
      "id": 4,
      "postId": 6,
      "userId": 1,
      "authorName": "Dara",
      "content": "The campus library third floor is very quiet."
    }
  ]
  ```

---

### Test 4: `GET /comments/1`
- **Request:**
  ```bash
  curl.exe -i -s http://localhost:3000/comments/1
  ```
- **Response Status:** `HTTP/1.1 200 OK`
- **Response Body:**
  ```json
  {
    "id": 1,
    "postId": 2,
    "userId": 1,
    "authorName": "Dara",
    "content": "Try the front desk, they can set it up on the spot."
  }
  ```

---

### Test 5: `GET /reports`
- **Request:**
  ```bash
  curl.exe -i -s http://localhost:3000/reports
  ```
- **Response Status:** `HTTP/1.1 200 OK`
- **Response Body:**
  ```json
  [
    {
      "id": 3,
      "reporterId": 2,
      "reason": "Scam",
      "postId": 1,
      "commentId": null,
      "status": "pending",
      "createdAt": "2026-10-27T08:00:00.000Z"
    },
    {
      "id": 2,
      "reporterId": 1,
      "reason": "Harassment",
      "postId": null,
      "commentId": 2,
      "status": "pending",
      "createdAt": "2026-10-26T09:00:00.000Z"
    },
    {
      "id": 1,
      "reporterId": 2,
      "reason": "Spam",
      "postId": 7,
      "commentId": null,
      "status": "pending",
      "createdAt": "2026-10-26T08:00:00.000Z"
    }
  ]
  ```

---

### Test 6: `GET /reports/1`
- **Request:**
  ```bash
  curl.exe -i -s http://localhost:3000/reports/1
  ```
- **Response Status:** `HTTP/1.1 200 OK`
- **Response Body:**
  ```json
  {
    "id": 1,
    "reporterId": 2,
    "reason": "Spam",
    "postId": 7,
    "commentId": null,
    "status": "pending",
    "createdAt": "2026-10-26T08:00:00.000Z"
  }
  ```

---

### Test 7: `POST /posts` (Valid Body)
- **Request:**
  ```bash
  curl.exe -i -s -X POST http://localhost:3000/posts \
    -H "Content-Type: application/json" \
    -d '{"title":"Math tutoring available","content":"Can help with calculus and linear algebra.","category":"Help","userId":1,"authorName":"Dara"}'
  ```
- **Response Status:** `HTTP/1.1 201 Created`
- **Response Body:**
  ```json
  {
    "id": 13,
    "userId": 1,
    "authorName": "Dara",
    "title": "Math tutoring available",
    "content": "Can help with calculus and linear algebra.",
    "category": "Help",
    "isClosed": false,
    "createdAt": "2026-11-21T15:20:58.650Z"
  }
  ```

---

### Test 8: `POST /posts` (Empty Title Validation)
- **Request:**
  ```bash
  curl.exe -i -s -X POST http://localhost:3000/posts \
    -H "Content-Type: application/json" \
    -d '{"title":"","content":"Some content","category":"Help","userId":1,"authorName":"Dara"}'
  ```
- **Response Status:** `HTTP/1.1 400 Bad Request`
- **Response Body:**
  ```json
  {
    "statusCode": 400,
    "error": "Bad Request",
    "message": [
      "title must be longer than or equal to 3 characters"
    ]
  }
  ```

---

### Test 9: `POST /posts` (2-Character Title Validation)
- **Request:**
  ```bash
  curl.exe -i -s -X POST http://localhost:3000/posts \
    -H "Content-Type: application/json" \
    -d '{"title":"Hi","content":"Some content","category":"Help","userId":1,"authorName":"Dara"}'
  ```
- **Response Status:** `HTTP/1.1 400 Bad Request`
- **Response Body:**
  ```json
  {
    "statusCode": 400,
    "error": "Bad Request",
    "message": [
      "title must be longer than or equal to 3 characters"
    ]
  }
  ```

---

### Test 10: `POST /posts` (Invalid Category Validation)
- **Request:**
  ```bash
  curl.exe -i -s -X POST http://localhost:3000/posts \
    -H "Content-Type: application/json" \
    -d '{"title":"Valid title","content":"Some content","category":"InvalidCategory","userId":1,"authorName":"Dara"}'
  ```
- **Response Status:** `HTTP/1.1 400 Bad Request`
- **Response Body:**
  ```json
  {
    "statusCode": 400,
    "error": "Bad Request",
    "message": [
      "category must be one of the following values: Question, Help, Rent, Sell"
    ]
  }
  ```

---

### Test 11: `POST /reports` (Both `postId` and `commentId` Provided)
- **Request:**
  ```bash
  curl.exe -i -s -X POST http://localhost:3000/reports \
    -H "Content-Type: application/json" \
    -d '{"reporterId":1,"reason":"Violation","postId":1,"commentId":1}'
  ```
- **Response Status:** `HTTP/1.1 400 Bad Request`
- **Response Body:**
  ```json
  {
    "statusCode": 400,
    "error": "Bad Request",
    "message": "A report must target either a post or a comment, not both or neither"
  }
  ```

---

### Test 12: `GET /posts/99999` (Non-existent Record)
- **Request:**
  ```bash
  curl.exe -i -s http://localhost:3000/posts/99999
  ```
- **Response Status:** `HTTP/1.1 404 Not Found`
- **Response Body:**
  ```json
  {
    "statusCode": 404,
    "error": "Not Found",
    "message": "Post 99999 not found"
  }
  ```

---

### Test 13: `GET /posts/abc` (ParseIntPipe Validation)
- **Request:**
  ```bash
  curl.exe -i -s http://localhost:3000/posts/abc
  ```
- **Response Status:** `HTTP/1.1 400 Bad Request`
- **Response Body:**
  ```json
  {
    "statusCode": 400,
    "error": "Bad Request",
    "message": "Validation failed (numeric string is expected)"
  }
  ```

---

### Test 14: `PATCH /posts/99999` (Non-existent Record)
- **Request:**
  ```bash
  curl.exe -i -s -X PATCH http://localhost:3000/posts/99999 \
    -H "Content-Type: application/json" \
    -d '{"title":"New title"}'
  ```
- **Response Status:** `HTTP/1.1 404 Not Found`
- **Response Body:**
  ```json
  {
    "statusCode": 404,
    "error": "Not Found",
    "message": "Post 99999 not found"
  }
  ```

---

### Test 15: `DELETE /posts/:id` (Existing Record)
- **Request:**
  ```bash
  curl.exe -i -s -X DELETE http://localhost:3000/posts/13
  ```
- **Response Status:** `HTTP/1.1 204 No Content`
- **Response Body:** *(Empty body)*

---

### Test 16: `DELETE /posts/:id` (Delete Again / Non-existent Record)
- **Request:**
  ```bash
  curl.exe -i -s -X DELETE http://localhost:3000/posts/13
  ```
- **Response Status:** `HTTP/1.1 404 Not Found`
- **Response Body:**
  ```json
  {
    "statusCode": 404,
    "error": "Not Found",
    "message": "Post 13 not found"
  }
  ```

---

## 3. Consistency Verification of Error JSON Shape

Every error response across the entire suite strictly adheres to the standard 3-field JSON structure defined in `jomnouy/docs/api-contract.md`:

```typescript
interface ApiErrorResponse {
  statusCode: number;           // HTTP status code (400, 404, etc.)
  error: string;                // HTTP status title ("Bad Request", "Not Found")
  message: string | string[];   // Plain-English description or array of validation errors
}
```

- **400 Validation Error (`ValidationPipe`):** returns `statusCode: 400`, `error: "Bad Request"`, and `message: string[]`.
- **400 Param Error (`ParseIntPipe`):** returns `statusCode: 400`, `error: "Bad Request"`, and `message: string`.
- **400 Business Rule (`ReportsService`):** returns `statusCode: 400`, `error: "Bad Request"`, and `message: string`.
- **404 Not Found (`NotFoundException`):** returns `statusCode: 404`, `error: "Not Found"`, and `message: string`.

**Contract Mismatch Report:** None. 100% compliant with `jomnouy/docs/api-contract.md`.


---

## 4. Stage 1 Tests: Usernames, Author Relation & Comment Replies

**Date:** December 11, 2026  
**Migration:** `20261211020000_usernames_and_replies`  
**Test Client:** `curl.exe` on Windows PowerShell against live NestJS + PostgreSQL container.

### Summary Results Table

| # | Test Case / Description | HTTP Request | Expected Status | Actual Status | Result |
|---|---|---|---|---|---|
| 17 | User search by username (`q=dar`) | `GET /users?q=dar` | `200 OK` | `200 OK` | **PASS** |
| 18 | User search by displayName (`q=Soph`) | `GET /users?q=Soph` | `200 OK` | `200 OK` | **PASS** |
| 19 | Post returns nested `author` object (no `authorName`) | `GET /posts/1` | `200 OK` | `200 OK` | **PASS** |
| 20 | Create post without `authorName` (author from `userId`) | `POST /posts` | `201 Created` | `201 Created` | **PASS** |
| 21 | Create post with missing `userId` | `POST /posts` (`userId: 999`) | `404 Not Found` | `404 Not Found` | **PASS** |
| 22 | Reply creation on existing comment (`parentId: 2`, `postId: 3`) | `POST /comments` | `201 Created` | `201 Created` | **PASS** |
| 23 | Reply to a comment on another post (`parentId: 2`, `postId: 1`) | `POST /comments` | `400 Bad Request` | `400 Bad Request` | **PASS** |
| 24 | Reply to a missing parent (`parentId: 99999`) | `POST /comments` | `404 Not Found` | `404 Not Found` | **PASS** |
| 25 | Delete parent comment cascades to its replies | `DELETE /comments/2` then `GET /comments/5` | `204` then `404` | `204` then `404` | **PASS** |

### Actual Responses Recorded

#### Test 17: User search by username (`GET /users?q=dar`)
- **Status:** `HTTP/1.1 200 OK`
- **Body:**
  ```json
  [{"id":1,"username":"dara","displayName":"Dara"}]
  ```

#### Test 18: User search by displayName (`GET /users?q=Soph`)
- **Status:** `HTTP/1.1 200 OK`
- **Body:**
  ```json
  [{"id":2,"username":"sophea","displayName":"Sophea"}]
  ```

#### Test 20: `POST /posts` without `authorName`
- **Request:**
  ```powershell
  '{"title":"Bookshelf for sale","content":"Light wood, 4 shelves, pickup on campus.","category":"Sell","userId":1}' | curl.exe -s -i -X POST http://localhost:3000/posts -H "Content-Type: application/json" --data-binary "@-"
  ```
- **Status:** `HTTP/1.1 201 Created`
- **Body:**
  ```json
  {"id":13,"userId":1,"title":"Bookshelf for sale","content":"Light wood, 4 shelves, pickup on campus.","category":"Sell","isClosed":false,"createdAt":"2026-12-11T01:59:58.958Z","author":{"id":1,"username":"dara","displayName":"Dara"}}
  ```

#### Test 22: Reply creation (`POST /comments`)
- **Request:**
  ```powershell
  '{"postId":3,"userId":1,"parentId":2,"content":"Sounds good, see you Saturday!"}' | curl.exe -s -i -X POST http://localhost:3000/comments -H "Content-Type: application/json" --data-binary "@-"
  ```
- **Status:** `HTTP/1.1 201 Created`
- **Body:**
  ```json
  {"id":5,"postId":3,"userId":1,"parentId":2,"content":"Sounds good, see you Saturday!","author":{"id":1,"username":"dara","displayName":"Dara"}}
  ```

#### Test 23: Reply to a comment on another post (`POST /comments`)
- **Request:**
  ```powershell
  '{"postId":1,"userId":1,"parentId":2,"content":"Wrong post reply"}' | curl.exe -s -i -X POST http://localhost:3000/comments -H "Content-Type: application/json" --data-binary "@-"
  ```
- **Status:** `HTTP/1.1 400 Bad Request`
- **Body:**
  ```json
  {"statusCode":400,"error":"Bad Request","message":"Parent comment 2 belongs to a different post"}
  ```

#### Test 24: Reply to a missing parent (`POST /comments`)
- **Request:**
  ```powershell
  '{"postId":3,"userId":1,"parentId":99999,"content":"Missing parent"}' | curl.exe -s -i -X POST http://localhost:3000/comments -H "Content-Type: application/json" --data-binary "@-"
  ```
- **Status:** `HTTP/1.1 404 Not Found`
- **Body:**
  ```json
  {"statusCode":404,"error":"Not Found","message":"Parent comment 99999 not found"}
  ```

#### Test 25: Deleting a parent removes its replies (cascade)
- **Step A (`DELETE /comments/2`):** `HTTP/1.1 204 No Content` *(empty body)*
- **Step B (`GET /comments/5`):** `HTTP/1.1 404 Not Found`
  ```json
  {"statusCode":404,"error":"Not Found","message":"Comment 5 not found"}
  ```
