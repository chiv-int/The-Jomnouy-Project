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

---

## 5. Report Reason Validation Tests (M3)

**Date:** December 14, 2026  
**Auth:** Bearer JWT from `POST /auth/login` (`dara@example.com`).  
**Test Client:** `curl.exe` on Windows PowerShell against live NestJS + PostgreSQL container.

### Summary Results Table

| # | Test Case / Description | HTTP Request | Expected Status | Actual Status | Result |
|---|---|---|---|---|---|
| 26 | Create report with valid reason (`"AI-generated"`) | `POST /reports` | `201 Created` | `201 Created` | **PASS** |
| 27 | Reject report with missing reason | `POST /reports` | `400 Bad Request` | `400 Bad Request` | **PASS** |
| 28 | Reject report with made-up reason (`"Too loud"`) | `POST /reports` | `400 Bad Request` | `400 Bad Request` | **PASS** |

### Actual Responses Recorded

#### Test 26: `POST /reports` with valid reason (`"AI-generated"`)
- **Request:**
  ```powershell
  '{"reason":"AI-generated","postId":2,"commentId":null}' | curl.exe -s -w "`nHTTP %{http_code}`n" -X POST http://localhost:3000/reports -H "Content-Type: application/json" -H "Authorization: Bearer $token" --data-binary "@-"
  ```
- **Status:** `HTTP 201`
- **Body:**
  ```json
  {"id":6,"reporterId":1,"reason":"AI-generated","postId":2,"commentId":null,"status":"pending","createdAt":"2026-12-14T03:18:12.111Z"}
  ```

#### Test 27: `POST /reports` with missing reason
- **Request:**
  ```powershell
  '{"postId":2,"commentId":null}' | curl.exe -s -w "`nHTTP %{http_code}`n" -X POST http://localhost:3000/reports -H "Content-Type: application/json" -H "Authorization: Bearer $token" --data-binary "@-"
  ```
- **Status:** `HTTP 400`
- **Body:**
  ```json
  {"statusCode":400,"error":"Bad Request","message":["reason must be one of the following values: Spam, AI-generated, Other"]}
  ```

#### Test 28: `POST /reports` with made-up reason (`"Too loud"`)
- **Request:**
  ```powershell
  '{"reason":"Too loud","postId":2,"commentId":null}' | curl.exe -s -w "`nHTTP %{http_code}`n" -X POST http://localhost:3000/reports -H "Content-Type: application/json" -H "Authorization: Bearer $token" --data-binary "@-"
  ```
- **Status:** `HTTP 400`
- **Body:**
  ```json
  {"statusCode":400,"error":"Bad Request","message":["reason must be one of the following values: Spam, AI-generated, Other"]}
  ```

---

## 6. Report Details (`Other` Explanation) Tests

**Date:** December 14, 2026  
**Migration:** `20261214033000_report_details`  
**Auth:** Bearer JWT from `POST /auth/login` (`dara@example.com`).  
**Test Client:** `curl.exe` on Windows PowerShell against live NestJS + PostgreSQL container.

### Summary Results Table

| # | Test Case / Description | HTTP Request | Expected Status | Actual Status | Result |
|---|---|---|---|---|---|
| 29 | `Other` with valid details (5–300 chars) | `POST /reports` | `201 Created` | `201 Created` | **PASS** |
| 30 | `Other` with no details | `POST /reports` | `400 Bad Request` | `400 Bad Request` | **PASS** |
| 31 | `Other` with 3-character details | `POST /reports` | `400 Bad Request` | `400 Bad Request` | **PASS** |
| 32 | `Other` with 301-character details | `POST /reports` | `400 Bad Request` | `400 Bad Request` | **PASS** |
| 33 | `Spam` with details sent returns `201` and stores `details: null` | `POST /reports` | `201 Created` (`details: null`) | `201 Created` (`details: null`) | **PASS** |

### Actual Responses Recorded

#### Test 29: `Other` with valid details (`POST /reports`)
- **Request:**
  ```powershell
  '{"reason":"Other","details":"Misleading price listed on this item.","postId":2,"commentId":null}' | curl.exe -s -w "`nHTTP %{http_code}`n" -X POST http://localhost:3000/reports -H "Content-Type: application/json" -H "Authorization: Bearer $token" --data-binary "@-"
  ```
- **Status:** `HTTP 201`
- **Body:**
  ```json
  {"id":8,"reporterId":1,"reason":"Other","details":"Misleading price listed on this item.","postId":2,"commentId":null,"status":"pending","createdAt":"2026-12-14T03:34:53.192Z"}
  ```

#### Test 30: `Other` with no details (`POST /reports`)
- **Request:**
  ```powershell
  '{"reason":"Other","postId":2,"commentId":null}' | curl.exe -s -w "`nHTTP %{http_code}`n" -X POST http://localhost:3000/reports -H "Content-Type: application/json" -H "Authorization: Bearer $token" --data-binary "@-"
  ```
- **Status:** `HTTP 400`
- **Body:**
  ```json
  {"statusCode":400,"error":"Bad Request","message":["details must be longer than or equal to 5 characters","details must be a string"]}
  ```

#### Test 31: `Other` with 3 characters (`POST /reports`)
- **Request:**
  ```powershell
  '{"reason":"Other","details":"abc","postId":2,"commentId":null}' | curl.exe -s -w "`nHTTP %{http_code}`n" -X POST http://localhost:3000/reports -H "Content-Type: application/json" -H "Authorization: Bearer $token" --data-binary "@-"
  ```
- **Status:** `HTTP 400`
- **Body:**
  ```json
  {"statusCode":400,"error":"Bad Request","message":["details must be longer than or equal to 5 characters"]}
  ```

#### Test 32: `Other` with 301 characters (`POST /reports`)
- **Status:** `HTTP 400`
- **Body:**
  ```json
  {"statusCode":400,"error":"Bad Request","message":["details must be shorter than or equal to 300 characters"]}
  ```

#### Test 33: `Spam` with details sent (`POST /reports`)
- **Request:**
  ```powershell
  '{"reason":"Spam","details":"Should be ignored and stored as null","postId":2,"commentId":null}' | curl.exe -s -w "`nHTTP %{http_code}`n" -X POST http://localhost:3000/reports -H "Content-Type: application/json" -H "Authorization: Bearer $token" --data-binary "@-"
  ```
- **Status:** `HTTP 201`
- **Body:**
  ```json
  {"id":9,"reporterId":1,"reason":"Spam","details":null,"postId":2,"commentId":null,"status":"pending","createdAt":"2026-12-14T03:34:53.291Z"}
  ```

---

## 7. Account Settings API Tests (`/users/me`, `/users/me/password`, `/users/username-available`)

**Date:** December 14, 2026  
**Migration:** `20261214034000_user_phone`  
**Auth:** Bearer JWT from `POST /auth/login` (`dara@example.com`, `sophea@example.com`).  
**Test Client:** `curl.exe` on Windows PowerShell against live NestJS + PostgreSQL container (re-seeded cleanly afterwards).

### Summary Results Table

| # | Test Case / Description | HTTP Request | Expected Status | Actual Status | Result |
|---|---|---|---|---|---|
| 34 | No token on all 4 new routes | `GET/PATCH /users/me`, `PATCH /users/me/password`, `GET /users/username-available` | `401 Unauthorized` | `401 Unauthorized` | **PASS** |
| 35 | Read own settings (includes `phone`) | `GET /users/me` | `200 OK` | `200 OK` | **PASS** |
| 36 | Empty update body | `PATCH /users/me` (`{}`) | `400 Bad Request` | `400 Bad Request` | **PASS** |
| 37 | Username already taken (`sophea`) | `PATCH /users/me` | `409 Conflict` | `409 Conflict` | **PASS** |
| 38 | Sending own current username (`dara`) | `PATCH /users/me` | `200 OK` | `200 OK` | **PASS** |
| 39 | Bad username format (`a!`) | `PATCH /users/me` | `400 Bad Request` | `400 Bad Request` | **PASS** |
| 40 | Duplicate displayName (`Sophea`) allowed | `PATCH /users/me` | `200 OK` | `200 OK` | **PASS** |
| 41 | Invalid phone (`12345`) | `PATCH /users/me` | `400 Bad Request` | `400 Bad Request` | **PASS** |
| 42 | Valid phone with spaces/dashes (`+855 12-345-678`) | `PATCH /users/me` | `200 OK` (cleaned) | `200 OK` (`+85512345678`) | **PASS** |
| 43 | Privacy: `GET /users/1` and `GET /posts/1` omit `phone`/`email`/`passwordHash` | `GET /users/1`, `GET /posts/1` | `200 OK` (no `phone`) | `200 OK` (no `phone`) | **PASS** |
| 44 | Phone already used by another user | `PATCH /users/me` (as Sophea) | `409 Conflict` | `409 Conflict` | **PASS** |
| 45 | Remove phone (`null`) | `PATCH /users/me` | `200 OK` (`phone: null`) | `200 OK` (`phone: null`) | **PASS** |
| 46 | Username availability (own `true`, taken `false`, bad format `400`) | `GET /users/username-available?username=...` | `200` / `200` / `400` | `200` / `200` / `400` | **PASS** |
| 47 | Wrong current password | `PATCH /users/me/password` | `400 Bad Request` | `400 Bad Request` | **PASS** |
| 48 | New password too short (`abc1`) | `PATCH /users/me/password` | `400 Bad Request` | `400 Bad Request` | **PASS** |
| 49 | Change password `204`, old login `401`, new login `200` | `PATCH /users/me/password` + `POST /auth/login` | `204`, `401`, `200` | `204`, `401`, `200` | **PASS** |

### Selected Recorded Responses
- **Username taken (`409`):** `{"statusCode":409,"error":"Conflict","message":"That username is already taken."}`
- **Phone already connected (`409`):** `{"statusCode":409,"error":"Conflict","message":"This phone number is already connected to another account."}`
- **Wrong current password (`400`):** `{"statusCode":400,"error":"Bad Request","message":"Current password is incorrect."}`
- **Public privacy check (`GET /users/1`):** `{"id":1,"username":"dara","displayName":"Sophea","role":"member"}` (no `phone`, `email`, or `passwordHash`).

---

## 8. Multi-Image Post API Tests (`POST /posts/:id/images`, `DELETE /posts/:id/images/:imageId`)

**Date:** December 28, 2026  
**Migration:** `20261228071540_post_images`  
**Auth:** Bearer JWT from `POST /auth/login` (`dara@example.com`, `sophea@example.com`).  
**Test Client:** `curl.exe` (live against built NestJS + PostgreSQL `jomnouy`) and Supertest (`jomnouy_test`).

### Summary Results Table

| # | Test Case / Description | HTTP Request | Expected Status | Actual Status | Result |
|---|---|---|---|---|---|
| 50 | No token on multi-image upload | `POST /posts/:id/images` | `401 Unauthorized` | `401 Unauthorized` *(e2e)* | **PASS** |
| 51 | Wrong owner on multi-image upload | `POST /posts/:id/images` (as Sophea) | `403 Forbidden` | `403 Forbidden` *(e2e)* | **PASS** |
| 52 | Upload 3 valid PNG images | `POST /posts/13/images` (3× `images` files) | `201 Created` (`images.length = 3`) | `201 Created` | **PASS** |
| 53 | Upload 6 files (exceeds `MAX_POST_IMAGES = 5`) | `POST /posts/13/images` (6× `images` files) | `400 Bad Request` | `400 Bad Request` (`"Too many files"`) | **PASS** |
| 54 | Batch with 1 valid + 1 fake PNG | `POST /posts/:id/images` | `400 Bad Request` (nothing stored) | `400 Bad Request` *(e2e)* | **PASS** |
| 55 | Wrong owner deleting an image | `DELETE /posts/:id/images/:imageId` (as Sophea) | `403 Forbidden` | `403 Forbidden` *(e2e)* | **PASS** |
| 56 | Owner deletes 1 image + file removed from disk | `DELETE /posts/13/images/10` | `204 No Content` | `204 No Content` (`exists=False`) | **PASS** |
| 57 | Delete post removes remaining image files | `DELETE /posts/13` | `204 No Content` | `204 No Content` (`exists=False`) | **PASS** |
| 58 | Existing seeded post backfill preserved | `GET /posts/1` | `200 OK` (`images[0].url = /uploads/seed-post-1.jpg`) | `200 OK` | **PASS** |

---

## 9. Multi-Image Comment API Tests (`POST /comments/:id/images`, `DELETE /comments/:id/images/:imageId`)

**Date:** December 28, 2026  
**Migration:** `20261228072033_comment_images`  
**Test Client:** Supertest e2e against `jomnouy_test` (with temporary uploads folder).

### Summary Results Table

| # | Test Case / Description | HTTP Request | Expected Status | Actual Status | Result |
|---|---|---|---|---|---|
| 59 | No token on comment image upload | `POST /comments/:id/images` | `401 Unauthorized` | `401 Unauthorized` | **PASS** |
| 60 | Wrong member AND moderator on comment image upload | `POST /comments/:id/images` | `403 Forbidden` | `403 Forbidden` | **PASS** |
| 61 | Upload 4 images (exceeds `MAX_COMMENT_IMAGES = 3`) | `POST /comments/:id/images` (4× files) | `400 Bad Request` (uniform JSON) | `400 Bad Request` | **PASS** |
| 62 | Batch with 1 valid + 1 fake PNG | `POST /comments/:id/images` | `400 Bad Request` (nothing stored) | `400 Bad Request` | **PASS** |
| 63 | Upload 2 valid PNG images to comment | `POST /comments/:id/images` (2× files) | `201 Created` (`images.length = 2`) | `201 Created` | **PASS** |
| 64 | Moderator cannot delete another user's comment image | `DELETE /comments/:id/images/:imageId` | `403 Forbidden` | `403 Forbidden` | **PASS** |
| 65 | Deleting parent comment removes parent + reply image files | `DELETE /comments/:parentId` | `204 No Content` (both files gone) | `204 No Content` | **PASS** |
| 66 | Deleting post removes post + comment image files | `DELETE /posts/:id` | `204 No Content` (uploads count back to start) | `204 No Content` | **PASS** |
