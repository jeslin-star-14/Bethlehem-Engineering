# Student Management & Academic Administration Portal

## Project Architecture, Functional Specification & Implementation Blueprint

**Document version:** 1.0\
**Status:** Initial project blueprint\
**Project type:** Multi-department institutional management web
application

------------------------------------------------------------------------

## 1. Project Overview

The Student Management & Academic Administration Portal is a centralized
web-based platform for managing the academic, administrative, financial,
and student-support activities of an educational institution.

The system supports multiple departments and provides role-specific
workspaces for:

-   Principal / Main Administrator
-   Administration Staff
-   Head of Department (HOD)
-   Faculty and Teachers
-   Mentors
-   Students

The application uses one centralized backend and database. Each user
sees only the modules and records permitted by their assigned role,
department, class, and responsibilities.

### 1.1 Main objectives

1.  Centralize student, staff, department, and academic records.
2.  Organize teaching, syllabus, timetable, and attendance operations.
3.  Give administrators institution-wide control over users and student
    status.
4.  Allow HODs to supervise their departments.
5.  Allow teachers to manage assigned subjects and classes.
6.  Allow mentors to monitor their assigned students.
7.  Give students secure access to their own academic and financial
    information.
8.  Maintain reliable records of approvals, payments, attendance
    changes, and administrative actions.

### 1.2 Recommended design principle

Do not build each portal as a separate application with separate
databases. Build a **single application with role-based dashboards and
centralized services**. This avoids duplicated records and allows
information to flow safely between departments.

------------------------------------------------------------------------

## 2. System Architecture

### 2.1 High-level architecture diagram

``` mermaid
flowchart TB
    subgraph USERS["Users"]
        P["Principal / Main Admin"]
        A["Administration Staff"]
        H["HOD"]
        T["Teacher / Faculty"]
        M["Mentor"]
        S["Student"]
    end

    subgraph FRONTEND["Web Application - Role-based Portals"]
        AP["Administration Portal"]
        HP["HOD Portal"]
        TP["Teacher Workspace"]
        MP["Mentor Workspace"]
        SP["Student Portal"]
        FP["Faculty Directory / Profile"]
    end

    subgraph BACKEND["Backend - REST API and Business Services"]
        AUTH["Authentication & Authorization"]
        USER["User and Role Management"]
        ORG["Department, Course and Class Management"]
        ACADEMIC["Academic, Subject and Syllabus Service"]
        ATT["Attendance Service"]
        EXAM["Examination and Result Service"]
        FIN["Fees and Payment Service"]
        TIME["Timetable and Calendar Service"]
        MENTOR["Mentorship and Student Support Service"]
        DOC["Document and Hall Ticket Service"]
        NOTIFY["Notification Service"]
        AUDIT["Audit and Reporting Service"]
    end

    DB[("Central Relational Database")]
    FILES[("Document / File Storage")]
    GOOGLE["Google Identity / OAuth"]
    PAY["Payment Gateway"]
    MAIL["Email / SMS Provider"]

    P --> AP
    A --> AP
    H --> HP
    T --> TP
    M --> MP
    S --> SP
    T --> FP

    AP --> AUTH
    HP --> AUTH
    TP --> AUTH
    MP --> AUTH
    SP --> AUTH
    FP --> AUTH

    AUTH --> USER
    USER --> ORG
    USER --> ACADEMIC
    ORG --> ATT
    ACADEMIC --> ATT
    ACADEMIC --> EXAM
    ORG --> TIME
    USER --> MENTOR
    EXAM --> DOC
    FIN --> DOC
    USER --> FIN
    ATT --> AUDIT
    EXAM --> AUDIT
    FIN --> AUDIT
    USER --> AUDIT

    USER --> DB
    ORG --> DB
    ACADEMIC --> DB
    ATT --> DB
    EXAM --> DB
    FIN --> DB
    TIME --> DB
    MENTOR --> DB
    AUDIT --> DB
    DOC --> FILES
    AUTH <--> GOOGLE
    FIN <--> PAY
    NOTIFY --> MAIL
    NOTIFY --> DB
```

### 2.2 Architecture layers

  -----------------------------------------------------------------------
  Layer                               Responsibility
  ----------------------------------- -----------------------------------
  Presentation layer                  Role-specific dashboards, pages,
                                      forms, tables and reports

  API layer                           Receives requests, validates input
                                      and returns responses

  Authentication layer                Login, session/token handling and
                                      identity verification

  Authorization layer                 Checks role, department, class and
                                      record-level permissions

  Business logic layer                Applies attendance, fees,
                                      examination and administrative
                                      rules

  Data layer                          Stores structured institutional
                                      data in a relational database

  File storage                        Stores profile photos, documents,
                                      receipts and generated hall tickets

  Integration layer                   Connects Google identity, payment
                                      gateway and notification providers
  -----------------------------------------------------------------------

### 2.3 Suggested technology stack

A practical stack for this project is:

  -----------------------------------------------------------------------
  Area                                Recommended technology
  ----------------------------------- -----------------------------------
  Frontend                            React + TypeScript

  UI                                  Tailwind CSS or Material UI

  Backend                             Java + Spring Boot

  API                                 REST API

  Database                            PostgreSQL

  ORM / database access               Spring Data JPA / Hibernate

  Authentication                      Spring Security

  API documentation                   OpenAPI / Swagger

  File storage                        Local storage for development;
                                      object storage for production

  Build tools                         Maven

  Deployment                          Ubuntu VPS, Nginx and HTTPS

  Version control                     Git and GitHub

  Testing                             JUnit, Mockito, API integration
                                      tests and frontend tests

  Monitoring                          Application logs and health checks
  -----------------------------------------------------------------------

This stack is a recommendation, not a restriction. The system can be
implemented with another stack if required.

> **Implemented Stack (Current Login & Administration Phase):**
>
> -   **Frontend:** React + TypeScript + Vite (`frontend/`)
> -   **Backend:** Python + FastAPI + SQLAlchemy + JWT (`backend/`)
> -   **Database:** SQLite (`bethlehem_portal.db`)
> -   **API Documentation:** Built-in FastAPI OpenAPI / Swagger UI (`/docs`)

------------------------------------------------------------------------

## 3. Roles, Responsibilities and Access Hierarchy

The application should implement **Role-Based Access Control (RBAC)**. A
role grants a set of permissions, while department, class, subject and
assigned-student relationships further restrict which records the user
can access.

### 3.1 Role hierarchy

``` mermaid
flowchart TD
    P["Principal / Main Administrator"]
    A["Administration"]
    H["HOD - Department Level"]
    T["Teacher / Faculty"]
    M["Mentor - Assigned Students"]
    S["Student - Own Records"]

    P --> A
    A --> H
    H --> T
    A --> M
    T --> S
    M --> S
```

This is an organizational view, not an assumption that every action must
pass through every role. The permission rules should explicitly define
who can perform each operation.

### 3.2 Role responsibility matrix

  ---------------------------------------------------------------------------------------------------------
  Module / Action             Principal     Administration          HOD      Teacher      Mentor    Student
  ------------------ ------------------ ------------------ ------------ ------------ ----------- ----------
  Institution-wide                 Full       Configurable           No           No          No         No
  dashboard                                                                                      

  Manage departments     Approve / Full  Full if delegated     View own           No          No         No

  Create student              Oversight               Full    Request /           No          No         No
  records                                                      View own                          
                                                                  dept.                          

  Activate / suspend     Approve / Full  Full if delegated    Recommend           No   Recommend         No
  student                                                                                        

  Assign teacher to           Oversight          Configure   Department           No          No         No
  subject/class                                                   scope                          

  Assign mentor               Oversight               Full    Recommend           No          No         No

  Manage syllabus             Oversight          Configure   Department     Assigned          No       View
                                                 structure        scope     subjects             

  Mark attendance          View reports       View reports   Department     Assigned        View Own record
                                                                reports      classes    assigned 
                                                                                        students 

  Edit attendance     Policy / approval         Controlled     Review /      Limited          No         No
                                                  override   approve if   correction             
                                                              delegated      request             

  Manage                      Oversight          Configure   Department     Assigned        View        Own
  exams/results                                                   scope       duties    assigned    results
                                                                                        students 

  Manage fees                 Oversight               Full         View           No          No Pay / view
                                                              permitted                                 own
                                                                reports                          

  View student        Institution scope  Institution scope          Own     Assigned    Assigned        Own
  profile                                                    department     students    students    profile

  Reports              Institution-wide   Institution-wide   Department     Assigned    Assigned        Own
                                                                             classes    students    records
  ---------------------------------------------------------------------------------------------------------

**Important:** "Full" access should still be protected by audit logging
and, for sensitive actions, confirmation or approval workflows. Avoid
giving every administration employee unrestricted access by default.

------------------------------------------------------------------------

## 4. Portal and Page Structure

The main navigation should be role-aware. Users should not see menu
items for modules they cannot access.

### 4.1 Administration Portal

The Administration Portal is the central operational control panel. The
Principal should have an institution-wide view. Authorized
administration staff can perform delegated tasks.

#### Suggested pages

1.  **Administration Dashboard**

    -   Total students, staff, departments and courses
    -   Active, inactive, suspended and graduated student counts
    -   Today's attendance summary
    -   Pending admissions and profile approvals
    -   Fee collection summary
    -   Upcoming examinations and institutional events
    -   Alerts and pending administrative tasks

2.  **Department Management**

    -   Create and update departments
    -   Assign HODs
    -   Set department status
    -   View department-level student and staff counts

3.  **Course and Programme Management**

    -   Create programmes and courses
    -   Define duration, semesters and academic regulations
    -   Map courses to departments

4.  **Class / Batch Management**

    -   Create academic years, batches, semesters and sections
    -   Assign students to classes
    -   Maintain class strength and class teacher assignments

5.  **Student Management**

    -   Create student profiles and admission records
    -   Update approved personal and academic details
    -   Transfer students between classes or departments with a recorded
        reason
    -   Activate, suspend, withdraw or graduate a student
    -   View student history and supporting documents

6.  **Student Status and Visibility**

    -   Search and filter students by status
    -   Mark a student as under review, suspended, withdrawn or inactive
    -   Show a clear status indicator in authorized faculty and HOD
        views
    -   Exclude a student from active class lists when the student's
        status requires it
    -   Record the reason, effective date, actor and supporting evidence
    -   Restore access after an authorized review

    A red indicator should mean a clearly defined status such as
    **Suspended** or **Action Required**. Do not use color alone:
    display the status text and accessible icon/label as well.

    "Invisible" should mean hidden from ordinary active class lists
    where appropriate, not erased from the database. Authorized
    administrators must retain an auditable record. Teachers should see
    only the minimum status information necessary to carry out their
    duties.

7.  **Staff and Faculty Management**

    -   Create staff profiles
    -   Assign department, designation and employment status
    -   Maintain joining date and approved salary information
    -   Assign teaching subjects and classes
    -   Record staff attendance and leave
    -   Maintain appointment and employment history

8.  **Mentor Assignment**

    -   Appoint a faculty member as a mentor
    -   Assign a group of students to that mentor
    -   Define assignment start and end dates
    -   Reassign students when a mentor changes
    -   View mentor workload and student coverage

9.  **Timetable Management**

    -   Configure working days and periods
    -   Assign classrooms, teachers and subjects
    -   Detect teacher/class/room timetable clashes
    -   Publish timetable versions

10. **Examination Management**

    -   Create examination schedules
    -   Configure subjects and maximum marks
    -   Set result publication rules
    -   Manage hall-ticket eligibility rules

11. **Fees and Finance**

    -   Configure fee categories and academic-year fee structures
    -   Assign fees to students
    -   Track due, paid, overdue and refunded amounts
    -   Record concessions and approved adjustments
    -   Reconcile online payment transactions
    -   Generate collection and outstanding reports

12. **Reports and Analytics**

    -   Student strength by department and class
    -   Staff and student attendance
    -   Fee collection and outstanding balances
    -   Examination performance
    -   Student status history
    -   Mentor allocation
    -   Export permitted reports

13. **Settings and Audit Logs**

    -   Academic year configuration
    -   Role and permission configuration
    -   Notification templates
    -   Audit trail of sensitive actions
    -   Integration settings

### 4.2 HOD Portal

The HOD is responsible for the academic and operational activities of
their own department.

#### Suggested pages

-   HOD Dashboard
-   Department Overview
-   Student Directory
-   Faculty Directory
-   Subject and Course Mapping
-   Syllabus Progress
-   Class and Section Overview
-   Department Timetable
-   Student Attendance Reports
-   Faculty Attendance Overview
-   Examination and Result Overview
-   Mentor Allocation Overview
-   Department Notices
-   Requests and Approvals
-   Department Reports

#### HOD responsibilities

-   Monitor attendance and syllabus completion.
-   Review teacher-submitted attendance corrections.
-   Monitor class performance and examination results.
-   Identify students with attendance or academic concerns.
-   Recommend student status changes to Administration.
-   Recommend faculty and mentor assignments.
-   Review department-level reports.

An HOD should not automatically access or modify records belonging to
another department.

### 4.3 Teacher / Faculty Workspace

It is useful to distinguish the **Faculty Directory** from the **Teacher
Workspace**:

-   Faculty Directory: staff profile, designation, department,
    employment status and approved employment details.
-   Teacher Workspace: teaching assignments, attendance, syllabus,
    classes and examination duties.

They can be two menu sections within one staff login rather than two
separate applications.

#### A. Teacher Dashboard

Display:

-   Assigned subjects
-   Assigned classes and sections
-   Today's timetable
-   Attendance tasks pending
-   Syllabus completion summary
-   Upcoming examinations
-   Mentor status, if appointed
-   Announcements and notifications

#### B. Teaching Assignment

Each teacher should see only the subjects and classes assigned to them.

An assignment should contain:

-   Academic year and semester
-   Department
-   Programme / course
-   Class, batch and section
-   Subject code and subject name
-   Assigned teacher
-   Assignment start and end dates
-   Assignment status

#### C. Class Selection and Student Attendance

A teacher may handle multiple classes. The teacher should select a class
before marking attendance.

Recommended workflow:

1.  Open **Attendance**.
2.  Select academic year and semester.
3.  Select the assigned class and section.
4.  Select the subject or attendance session, depending on institutional
    policy.
5.  Select the date and period.
6.  Load the students belonging to that class.
7.  Mark each student Present, Absent, Late or On Duty if supported by
    policy.
8.  Review the attendance summary.
9.  Submit attendance.
10. Allow corrections only through a controlled correction workflow.

The system should prevent duplicate attendance entries for the same
student, class/session and date. If attendance is subject-wise, the
unique rule must include the subject and period.

Attendance should be locked after the configured submission window. A
correction should record the old value, new value, reason, requester,
approver and timestamp.

#### D. Syllabus Management

Teachers should be able to:

-   View assigned subjects and syllabus units.
-   Open unit and topic lists.
-   Mark topics as Not Started, In Progress or Completed.
-   Enter the teaching date and completion notes.
-   Track planned versus completed syllabus.
-   Upload permitted learning materials.
-   Submit syllabus progress for HOD review.

The syllabus structure should be created or approved by the authorized
academic role. Teachers should update teaching progress rather than
silently changing the official syllabus.

#### E. Teacher Attendance

-   View personal attendance history.
-   View monthly attendance summary.
-   Submit leave requests.
-   View approved and pending leave.
-   Request correction for an attendance record.
-   **Biometric Punching Machine Integration (Planned):** Faculty profiles store `punching_machine_id`, `biometric_access_enabled`, and `biometric_sync_status` (`PENDING_SETUP` / `ACTIVE` / `DISABLED`). Hardware punching machine logs will be connected and synchronized automatically in a subsequent setup phase.

#### F. Salary Information

-   View own monthly salary statement if enabled.
-   View payslip history and payment status.
-   View approved allowances and deductions where permitted.

Salary processing and salary approval should be restricted to authorized
administration or finance users. Teachers should not see other staff
members' salary details.

#### G. Examination Duties

-   View assigned examination duties.
-   Enter marks for assigned subjects when authorized.
-   Save marks as draft.
-   Submit marks for review.
-   View correction requests and approval status.

#### H. Mentor Tab (Conditional)

If Administration appoints a teacher as a mentor, a **Mentor** tab
should automatically appear in that staff member's portal.

If the teacher is not appointed as a mentor, the tab should not be
displayed.

### 4.4 Mentor Workspace

A mentor is a faculty member who is assigned responsibility for a
defined group of students.

#### Suggested pages

-   Mentor Dashboard
-   My Assigned Students
-   Student Profile Overview
-   Attendance Monitoring
-   Academic Performance
-   Fee Status Summary (only if permitted and necessary)
-   Mentoring Session Records
-   Student Feedback / Concerns
-   Parent / Guardian Communication Log
-   Follow-up Tasks
-   Mentor Reports

#### Mentor workflow

1.  Administration appoints a faculty member as a mentor.
2.  Administration assigns students to that mentor.
3.  The mentor sees only assigned students.
4.  The mentor reviews attendance and academic alerts.
5.  The mentor records meetings and follow-up actions.
6.  The mentor can recommend support or administrative review.
7.  Authorized Administration decides any formal suspension, withdrawal
    or status change.

Mentors should not independently suspend, withdraw or delete student
records.

### 4.5 Student Portal

Students should have access only to their own records.

#### Suggested pages

1.  **Student Dashboard**

    -   Profile summary
    -   Today's timetable
    -   Attendance percentage
    -   Recent examination results
    -   Fee due and payment status
    -   Notices and alerts

2.  **My Profile**

    -   Student ID / registration number
    -   Name and contact information
    -   Department and programme
    -   Semester, class and section
    -   Guardian details
    -   Profile photo and permitted documents

3.  **My Timetable**

    -   Daily timetable
    -   Weekly timetable
    -   Subject, teacher, room and period
    -   Examination timetable

4.  **My Attendance**

    -   Daily attendance
    -   Subject-wise attendance
    -   Monthly summary
    -   Attendance percentage
    -   Attendance correction request, if permitted

5.  **Examination and Results**

    -   Examination schedule
    -   Subject-wise marks
    -   Grades and result status
    -   Published semester results
    -   Downloadable result statement, if approved

6.  **Hall Ticket**

    -   Eligibility status
    -   Outstanding requirements
    -   Hall-ticket generation after authorization
    -   Download and print
    -   Verification code or QR code, if adopted

    Hall-ticket generation should depend on configurable rules, such as
    examination registration, fee clearance or approved exceptions. Do
    not hard-code a single rule for every institution.

7.  **Fees and Payments**

    -   Fee structure
    -   Fee invoices
    -   Due dates
    -   Outstanding balance
    -   Online payment
    -   Payment status

8.  **Payment History / Receipts**

    -   Successful transactions
    -   Transaction reference
    -   Amount and payment date
    -   Downloadable receipt
    -   Failed or pending payment status
    -   Refund status, where applicable

    A payment must be marked successful only after server-side
    verification with the payment provider. A browser redirect alone is
    not proof of payment.

9.  **Feedback and Requests**

    -   Submit feedback
    -   Submit academic or administrative request
    -   Track request status
    -   View replies where authorized

10. **Notices and Notifications**

    -   Department notices
    -   Examination announcements
    -   Fee reminders
    -   Timetable changes
    -   Important institutional announcements

11. **Account and Security**

    -   Change password
    -   Manage account recovery
    -   View permitted login/session information
    -   Sign out

### 4.6 Parent / Guardian Portal

Parents and guardians receive dedicated read/payment access to their ward's academic and financial progress without exposing administrative or unrelated student records.

#### Authentication Rules

-   **Login Identifier:** Student Registration Number (`reg_no`).
-   **Password:** Student Date of Birth (`YYYY-MM-DD` or `DD-MM-YYYY`), configured and enabled by Administration (`Student Affairs`) via the Administration API.
-   Administration can enable or disable `parent_access_enabled` per student record.

#### Suggested Parent Pages & Capabilities

1.  **Student Attendance** — Daily, monthly, and subject-wise attendance percentage and shortage alerts.
2.  **Examination Marks & Results** — Internal assessment marks, semester grades, and downloadable result statements.
3.  **Fees & Online Payments** — Outstanding fee dues, fee structure, due dates, online payment checkout, and verified payment receipts.
4.  **Guardian Notices** — Institutional circulars, fee reminders, and parent-teacher announcements.

------------------------------------------------------------------------

## 5. Additional Modules Recommended

These modules are important for a complete institutional platform, even
if they are introduced after the first release.

  -----------------------------------------------------------------------
  Module                  Purpose                 Priority
  ----------------------- ----------------------- -----------------------
  Admissions              Applicant registration, High
                          application review and  
                          admission conversion    

  Academic Calendar       Holidays, working days, High
                          examination periods and 
                          events                  

  Leave Management        Student and staff leave High
                          requests and approvals  

  Notifications           In-app and email        High
                          notifications for       
                          important events        

  Document Management     Secure storage of       High
                          certificates and        
                          institutional documents 

  Library Management      Book issue, return,     Medium
                          fine and availability   

  Grievance / Helpdesk    Student and staff       Medium
                          complaints with         
                          tracking                

  Placement / Internship  Placement records,      Medium
                          drives and internship   
                          tracking                

  Transport / Hostel      Route, vehicle, hostel  Optional
                          and allocation records  

  Parent / Guardian       Limited view of a       Optional
  Access                  student's permitted     
                          academic information    

  Inventory / Assets      Department equipment    Optional
                          and asset tracking      

  Audit and Compliance    Traceability of         High
                          sensitive actions and   
                          data changes            
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 6. Core Business Workflows

### 6.1 Student admission and activation

``` mermaid
flowchart TD
    A["Administration creates admission record"] --> B["Enter student and guardian details"]
    B --> C["Assign department, programme and batch"]
    C --> D["Validate required documents"]
    D --> E{"Approved?"}
    E -- "No" --> F["Return for correction / reject with reason"]
    F --> B
    E -- "Yes" --> G["Create student account"]
    G --> H["Assign class and section"]
    H --> I["Set status to Active"]
    I --> J["Student can access Student Portal"]
```

### 6.2 Student suspension / withdrawal / visibility

``` mermaid
flowchart TD
    A["Concern identified"] --> B["Authorized user submits recommendation or case"]
    B --> C["Administration reviews evidence and policy"]
    C --> D{"Decision"}
    D -- "No action" --> E["Close case with reason"]
    D -- "Further review" --> F["Set Under Review if policy permits"]
    D -- "Suspend" --> G["Set Suspended status"]
    D -- "Withdraw" --> H["Set Withdrawn status"]
    G --> I["Update authorized portal visibility and access"]
    H --> I
    I --> J["Record reason, actor, date and audit event"]
    J --> K["Notify relevant authorized parties"]
    K --> L["Retain historical academic and financial records"]
```

**Status definitions must be explicit:**

-   Active: currently enrolled and participating.
-   Under Review: a case is being reviewed; not automatically a
    suspension.
-   Suspended: access or participation restricted according to
    institutional policy.
-   Withdrawn: student has formally left the institution.
-   Graduated: programme completed.
-   Inactive: a defined administrative state, not a substitute for
    deleting records.

A suspended or withdrawn student should not appear in normal active
class lists, but historical attendance, marks, invoices and receipts
must remain available to authorized users.

### 6.3 Teacher attendance workflow

``` mermaid
flowchart TD
    A["Teacher logs in"] --> B["Open Attendance"]
    B --> C["Select assigned class and section"]
    C --> D["Select date, subject and period"]
    D --> E["System loads enrolled students"]
    E --> F["Mark attendance"]
    F --> G["Review totals and missing entries"]
    G --> H{"Submit?"}
    H -- "No" --> F
    H -- "Yes" --> I["Save attendance"]
    I --> J["Update student attendance summary"]
    J --> K["Make report available to authorized HOD / Mentor / Student"]
```

### 6.4 Mentor assignment workflow

``` mermaid
flowchart TD
    A["Administration opens Mentor Assignment"] --> B["Select faculty member"]
    B --> C["Set mentor appointment and dates"]
    C --> D["Select students"]
    D --> E["Validate duplicate / conflicting assignments"]
    E --> F["Save assignment"]
    F --> G["Enable Mentor tab for appointed faculty"]
    G --> H["Show assigned students in Mentor Workspace"]
    H --> I["Mentor records sessions and follow-ups"]
```

### 6.5 Fee payment workflow

``` mermaid
sequenceDiagram
    actor Student
    participant Portal
    participant Backend
    participant Gateway as Payment Gateway
    participant DB as Database

    Student->>Portal: Select invoice and Pay
    Portal->>Backend: Create payment order
    Backend->>DB: Save pending transaction
    Backend->>Gateway: Create gateway order
    Gateway-->>Student: Payment interface
    Student->>Gateway: Complete payment
    Gateway->>Backend: Signed callback / webhook
    Backend->>Backend: Verify signature and transaction
    Backend->>DB: Update payment status
    Backend-->>Portal: Return verified status
    Portal-->>Student: Show receipt when successful
```

### 6.6 Examination and hall-ticket workflow

1.  Authorized staff creates the examination.
2.  Subjects, dates, rooms and applicable rules are configured.
3.  Students are mapped to the examination.
4.  The system checks eligibility using configured rules.
5.  Exceptions are routed to authorized staff for approval.
6.  Hall tickets are generated for eligible students.
7.  Students download the published hall ticket.
8.  Any reissue or correction is recorded in the audit log.

### 6.7 Result publication workflow

1.  Teacher enters marks for assigned subjects.
2.  Teacher saves marks as draft.
3.  Teacher submits marks.
4.  Authorized HOD / examination staff reviews the submission.
5.  Corrections are requested if necessary.
6.  Authorized role approves and publishes results.
7.  Student can view only published results.

------------------------------------------------------------------------

## 7. Database Architecture

Use PostgreSQL or another relational database. The database should be
normalized and should preserve historical records when staff, student,
class or course assignments change.

### 7.1 Main entity relationship diagram

``` mermaid
erDiagram
    DEPARTMENT ||--o{ PROGRAMME : offers
    DEPARTMENT ||--o{ STAFF : employs
    DEPARTMENT ||--o{ STUDENT : contains
    PROGRAMME ||--o{ CLASS_GROUP : has
    ACADEMIC_YEAR ||--o{ CLASS_GROUP : defines
    CLASS_GROUP ||--o{ STUDENT_ENROLLMENT : contains
    STUDENT ||--o{ STUDENT_ENROLLMENT : has
    USER ||--o| STUDENT : may_link
    USER ||--o| STAFF : may_link
    STAFF ||--o{ TEACHING_ASSIGNMENT : receives
    SUBJECT ||--o{ TEACHING_ASSIGNMENT : assigned
    CLASS_GROUP ||--o{ TEACHING_ASSIGNMENT : uses
    SUBJECT ||--o{ SYLLABUS_UNIT : contains
    STAFF ||--o{ ATTENDANCE_SESSION : creates
    CLASS_GROUP ||--o{ ATTENDANCE_SESSION : has
    ATTENDANCE_SESSION ||--o{ ATTENDANCE_RECORD : contains
    STUDENT ||--o{ ATTENDANCE_RECORD : receives
    STAFF ||--o{ MENTOR_ASSIGNMENT : appointed
    STUDENT ||--o{ MENTOR_ASSIGNMENT : assigned
    EXAMINATION ||--o{ EXAM_RESULT : has
    STUDENT ||--o{ EXAM_RESULT : receives
    SUBJECT ||--o{ EXAM_RESULT : for
    STUDENT ||--o{ FEE_INVOICE : billed
    FEE_INVOICE ||--o{ PAYMENT_TRANSACTION : paid_by
    STUDENT ||--o{ STUDENT_DOCUMENT : owns
    USER ||--o{ AUDIT_LOG : performs

    USER {
        uuid id PK
        string email
        string password_hash
        string account_status
    }
    DEPARTMENT {
        uuid id PK
        string code
        string name
        boolean active
    }
    STAFF {
        uuid id PK
        uuid user_id FK
        uuid department_id FK
        string employee_number
        string designation
        string employment_status
    }
    STUDENT {
        uuid id PK
        uuid user_id FK
        string registration_number
        string full_name
        string student_status
    }
    PROGRAMME {
        uuid id PK
        uuid department_id FK
        string name
        int duration
    }
    CLASS_GROUP {
        uuid id PK
        uuid programme_id FK
        uuid academic_year_id FK
        string semester
        string section
    }
    SUBJECT {
        uuid id PK
        string subject_code
        string subject_name
        int credits
    }
    ATTENDANCE_SESSION {
        uuid id PK
        uuid class_group_id FK
        uuid subject_id FK
        uuid teacher_id FK
        date session_date
        string period
    }
    ATTENDANCE_RECORD {
        uuid id PK
        uuid session_id FK
        uuid student_id FK
        string attendance_status
    }
    MENTOR_ASSIGNMENT {
        uuid id PK
        uuid staff_id FK
        uuid student_id FK
        date start_date
        date end_date
    }
    FEE_INVOICE {
        uuid id PK
        uuid student_id FK
        decimal total_amount
        string invoice_status
    }
    PAYMENT_TRANSACTION {
        uuid id PK
        uuid invoice_id FK
        decimal amount
        string payment_status
        string provider_reference
    }
    AUDIT_LOG {
        uuid id PK
        uuid actor_user_id FK
        string action
        string entity_type
        uuid entity_id
        datetime created_at
    }
```

### 7.2 Recommended database tables

  -----------------------------------------------------------------------
  Group                               Tables
  ----------------------------------- -----------------------------------
  Identity and access                 users, roles, permissions,
                                      user_roles, role_permissions,
                                      login_sessions

  Organization                        departments, programmes,
                                      academic_years, semesters,
                                      class_groups, sections

  Student records                     students, student_enrollments,
                                      guardians, student_documents,
                                      student_status_history

  Staff records                       staff, staff_attendance,
                                      staff_leave, salary_statements,
                                      staff_assignments

  Academic                            subjects, curriculum,
                                      syllabus_units, syllabus_topics,
                                      teaching_assignments

  Timetable                           timetable, timetable_periods,
                                      classrooms, academic_calendar

  Attendance                          attendance_sessions,
                                      attendance_records,
                                      attendance_correction_requests

  Mentoring                           mentor_assignments,
                                      mentoring_sessions,
                                      mentor_followups

  Examination                         examinations, exam_subjects,
                                      exam_registrations, exam_marks,
                                      published_results, hall_tickets

  Finance                             fee_categories, fee_structures,
                                      student_invoices,
                                      payment_transactions, receipts,
                                      refunds, concessions

  Communication                       notices, notifications, feedback,
                                      support_requests

  Governance                          audit_logs, approval_requests,
                                      system_settings
  -----------------------------------------------------------------------

### 7.3 Important database rules

-   Use UUIDs or another consistent primary-key strategy.
-   Use foreign keys to maintain relationships.
-   Use unique constraints for registration numbers, employee numbers
    and subject codes where applicable.
-   Store money in fixed-precision decimal columns, never floating-point
    columns.
-   Store timestamps consistently and display them in the institution's
    configured time zone.
-   Store payment provider references and webhook verification details
    safely.
-   Do not store raw passwords; store strong password hashes.
-   Do not delete academic or financial history just because a student
    becomes inactive.
-   Use transactions for multi-step operations such as payment
    reconciliation and result publication.
-   Use database constraints to prevent duplicate attendance and
    duplicate payment processing.

------------------------------------------------------------------------

## 8. Authorization and Security Design

Security must be designed from the beginning, not added after the
application is complete.

### 8.1 Role and scope checks

A user should pass both role checks and record-scope checks.

Examples:

-   A teacher can mark attendance only for an assigned class and
    subject.
-   A mentor can access only currently assigned students.
-   An HOD can view records only for their department.
-   A student can access only their own profile, results, invoices and
    receipts.
-   Administration access is limited according to delegated permissions.
-   Principal access can be institution-wide, with sensitive actions
    audited.

Never rely only on hiding frontend buttons. The backend must enforce
every permission.

### 8.2 Authentication

Implemented and recommended authentication flows:

-   **Role Selection Landing (`/`):** Displays public login paths for **Students** and **Staffs & Parents** only.
-   **Hidden Student Affairs Administration (`/student-affairs`):** Kept hidden from the public role-selection screen. Student Affairs administrators sign in here to view institution-wide users, audit logs, student parent-access settings, and faculty punching machine status.
-   **Student Login (`/student-login`):** Designed for **Google OAuth / OpenID Connect** (`Continue with Google`). A temporary **Developer Simple Login** (Reg No or email + password) is enabled for local development until Google Cloud OAuth credentials (`GOOGLE_CLIENT_ID`) are configured.
-   **Faculty / Staff Login (`/staff-parent-login`):** Uses Staff ID / Username and an administration-issued initial password (`bcrypt` hashed, with `must_change_password` support).
-   **Parent / Guardian Login (`/staff-parent-login`):** Uses the student's **Registration Number** and **Date of Birth** configured by Administration in SQLite.
-   **Tokens:** Short-lived signed JWT bearer tokens with role and portal claims enforced server-side.
-   Password reset through verified email or Student Affairs administration.
-   Multi-factor authentication for privileged accounts where feasible.

### 8.3 Google sign-in integration

Google sign-in should be added after the core application has been
tested, as planned.

Recommended approach:

1.  Create a Google Cloud project.
2.  Configure the OAuth consent screen.
3.  Configure the authorized web application / OAuth client.
4.  Add the correct authorized origins and redirect URIs.
5.  Implement Google OpenID Connect sign-in on the backend.
6.  Verify the Google ID token on the server.
7.  Match the verified identity to an existing institutional user.
8.  Apply the portal's own role and department permissions.
9.  Create or link the account only according to the institution's
    account-provisioning policy.

**Important:** Google sign-in proves identity; it must not automatically
grant a user the Principal, HOD, Teacher or Administration role.
Institutional roles must be assigned and approved within this portal.

Do not put Google client secrets in frontend source code or commit
secrets to GitHub.

### 8.4 Audit logging

Record sensitive actions such as:

-   Student activation, suspension, withdrawal and restoration
-   Staff appointment and role changes
-   Mentor assignments
-   Attendance creation and correction
-   Marks entry, correction and publication
-   Fee adjustments, refunds and payment reconciliation
-   Permission changes
-   Hall-ticket generation and reissue

Each audit record should include the actor, action, affected record,
timestamp, reason where required, and relevant before/after values.
Restrict access to audit logs.

### 8.5 Privacy and data protection

-   Collect only information required by the institution.
-   Restrict salary, guardian, identity and financial records.
-   Encrypt network traffic using HTTPS.
-   Protect sensitive stored files and backups.
-   Define retention and deletion policies.
-   Use least-privilege access.
-   Do not expose internal student status reasons to users who do not
    need them.
-   Provide secure backups and test restoration.

------------------------------------------------------------------------

## 9. API Design

Use versioned REST endpoints. Example endpoint groups:

  --------------------------------------------------------------------------------
  Area                                Example endpoints
  ----------------------------------- --------------------------------------------
  Authentication                      POST `/api/v1/auth/login`, POST
                                      `/api/v1/auth/logout`

  Users                               GET `/api/v1/users/me`, GET `/api/v1/users`

  Departments                         GET/POST `/api/v1/departments`

  Students                            GET/POST `/api/v1/students`, PATCH
                                      `/api/v1/students/{id}/status`

  Staff                               GET/POST `/api/v1/staff`

  Assignments                         GET/POST `/api/v1/teaching-assignments`

  Attendance                          GET/POST `/api/v1/attendance/sessions`, POST
                                      `/api/v1/attendance/sessions/{id}/records`

  Syllabus                            GET `/api/v1/subjects/{id}/syllabus`, PATCH
                                      `/api/v1/syllabus-topics/{id}/progress`

  Mentors                             POST `/api/v1/mentor-assignments`, GET
                                      `/api/v1/mentors/me/students`

  Timetable                           GET/POST `/api/v1/timetable`

  Examinations                        GET/POST `/api/v1/examinations`

  Results                             POST `/api/v1/examinations/{id}/marks`, POST
                                      `/api/v1/results/{id}/publish`

  Fees                                GET `/api/v1/students/me/invoices`, POST
                                      `/api/v1/payments/orders`

  Receipts                            GET `/api/v1/payments/{id}/receipt`

  Hall tickets                        GET `/api/v1/students/me/hall-ticket`, POST
                                      `/api/v1/hall-tickets/{id}/generate`

  Feedback                            POST `/api/v1/feedback`, GET
                                      `/api/v1/feedback/mine`

  Audit                               GET `/api/v1/audit-logs`
  --------------------------------------------------------------------------------

These are illustrative endpoint names. Each endpoint needs
request/response schemas, validation, authorization rules, error
handling and tests.

------------------------------------------------------------------------

## 10. Frontend Navigation Structure

Example navigation by role:

``` text
Student Management Portal
│
├── Administration
│   ├── Dashboard
│   ├── Departments
│   ├── Programmes & Courses
│   ├── Academic Years & Classes
│   ├── Students
│   ├── Student Status / Cases
│   ├── Staff & Faculty
│   ├── Mentor Assignments
│   ├── Timetable
│   ├── Examinations
│   ├── Fees & Finance
│   ├── Reports
│   ├── Notices
│   ├── Approvals
│   └── Settings & Audit Logs
│
├── HOD
│   ├── Dashboard
│   ├── Department
│   ├── Students
│   ├── Faculty
│   ├── Subjects & Syllabus
│   ├── Timetable
│   ├── Attendance Reports
│   ├── Examination Reports
│   ├── Mentor Overview
│   └── Requests & Reports
│
├── Teacher / Faculty
│   ├── Dashboard
│   ├── My Profile
│   ├── My Teaching Assignments
│   ├── My Classes
│   ├── Student Attendance
│   ├── My Syllabus
│   ├── My Timetable
│   ├── Staff Attendance & Leave
│   ├── Examination Duties
│   ├── Salary Statements
│   └── Mentor [only when appointed]
│
├── Mentor
│   ├── Dashboard
│   ├── Assigned Students
│   ├── Attendance Monitoring
│   ├── Academic Monitoring
│   ├── Mentoring Sessions
│   └── Follow-up Tasks
│
└── Student
    ├── Dashboard
    ├── My Profile
    ├── My Timetable
    ├── My Attendance
    ├── Examinations & Results
    ├── Hall Ticket
    ├── Fees & Payments
    ├── Receipts
    ├── Feedback & Requests
    ├── Notices
    └── Account Settings
```

------------------------------------------------------------------------

## 11. Reports and Dashboard Metrics

### Principal / Administration

-   Total active students and staff
-   Department-wise student strength
-   Attendance trends
-   Fee collection and outstanding amounts
-   Examination performance
-   Admissions and withdrawals
-   Staff attendance
-   Pending approvals

### HOD

-   Department student count
-   Class-wise attendance
-   Subject-wise attendance
-   Syllabus completion percentage
-   Faculty teaching allocation
-   Examination performance
-   Students requiring academic follow-up

### Teacher

-   Assigned classes and subjects
-   Attendance completion status
-   Student attendance summaries
-   Syllabus completion by subject
-   Upcoming teaching and examination duties

### Mentor

-   Number of assigned students
-   Students below attendance threshold
-   Academic alerts
-   Open follow-up tasks
-   Mentoring sessions completed

### Student

-   Personal attendance percentage
-   Today's and weekly timetable
-   Latest published results
-   Fee due and payment history
-   Notices and pending tasks

All metrics must be calculated from authorized, current records. Define
formulas consistently---for example, whether approved leave is excluded
from attendance percentage.

------------------------------------------------------------------------

## 12. Notifications and Alerts

The system should support in-app notifications first, with email
integration as a subsequent step.

Examples:

  -----------------------------------------------------------------------
  Event                               Recipient
  ----------------------------------- -----------------------------------
  Student account activated           Student

  Student status changed              Authorized Administration and
                                      relevant users

  Attendance marked / published       Student, where institution policy
                                      allows

  Attendance falls below threshold    Student, Mentor and authorized HOD

  Fee due reminder                    Student

  Payment successful                  Student and Finance

  Payment failure                     Student

  Timetable changed                   Affected students and teachers

  Result published                    Relevant students

  Mentor assigned                     Mentor and assigned students

  Leave approved / rejected           Applicant
  -----------------------------------------------------------------------

Notifications should avoid exposing confidential details in email
subject lines or lock-screen previews.

------------------------------------------------------------------------

## 13. Testing Strategy

Testing should happen before Google sign-in and production integrations
are introduced.

### 13.1 Testing levels

1.  Unit testing: business rules and individual service methods.
2.  Integration testing: backend, database and API interactions.
3.  API authorization testing: verify that roles cannot access
    unauthorized records.
4.  Frontend testing: forms, navigation, loading states and error
    handling.
5.  End-to-end testing: complete workflows from login to completion.
6.  Security testing: authentication, authorization, input validation
    and file access.
7.  Performance testing: large student lists, attendance submission and
    reports.
8.  User acceptance testing: Principal, Administration, HOD, teachers,
    mentors and students validate their workflows.

### 13.2 Critical test cases

-   Teacher cannot mark attendance for an unassigned class.
-   Student cannot access another student's records by changing an ID in
    a URL.
-   HOD cannot access another department's restricted records.
-   Mentor cannot access a student who is not assigned to them.
-   Student suspension updates the appropriate access and active class
    visibility.
-   Student historical marks and payments remain preserved after
    withdrawal.
-   Duplicate attendance submissions are rejected or safely handled.
-   Payment callback verification prevents forged success responses.
-   Duplicate payment webhooks do not create duplicate receipts.
-   Hall tickets are not issued to ineligible students unless an
    authorized exception is recorded.
-   Result publication is restricted to authorized roles.
-   Every sensitive administrative change creates an audit record.

------------------------------------------------------------------------

## 14. Development Roadmap

Build the system in phases. Do not attempt every module at once.

### Phase 1 --- Foundation

-   Confirm institutional rules and role hierarchy.
-   Create frontend and backend projects.
-   Configure PostgreSQL.
-   Create user, role and permission models.
-   Implement login and protected routes.
-   Create department and academic-year structure.
-   Build the initial administration dashboard.

**Deliverable:** Secure application foundation with role-based
navigation.

### Phase 2 --- Administration and Master Data

-   Department management
-   Programme and course management
-   Class, section and batch management
-   Student registration and profile
-   Staff and faculty profiles
-   Student status management
-   Mentor appointment and assignment

**Deliverable:** Institution records and administrative workflows.

### Phase 3 --- Academic Operations

-   Subject and syllabus configuration
-   Teacher assignment
-   Timetable management
-   Teacher class selection
-   Student attendance
-   Teacher attendance and leave
-   Syllabus progress monitoring

**Deliverable:** Working HOD and Teacher portals.

### Phase 4 --- Student Services

-   Student dashboard
-   Personal profile
-   Timetable
-   Attendance history
-   Notices and notifications
-   Feedback and requests
-   Mentor workspace

**Deliverable:** Student and Mentor portals.

### Phase 5 --- Examinations and Finance

-   Examination setup
-   Marks entry and approval
-   Result publication
-   Hall-ticket eligibility and generation
-   Fee structures and invoices
-   Payment gateway integration
-   Receipts and payment reconciliation

**Deliverable:** Examination and fee management.

### Phase 6 --- Testing and Security Hardening

-   Role and record-scope testing
-   Workflow testing
-   Security review
-   Performance testing
-   Backup and recovery testing
-   User acceptance testing
-   Bug fixes and release preparation

**Deliverable:** Tested release candidate.

### Phase 7 --- Google and External Integrations

-   Google OAuth / OpenID Connect
-   Email notifications
-   Production payment gateway configuration
-   Optional SMS provider
-   Production domain, HTTPS and deployment configuration

**Deliverable:** Production-ready integrated platform.

Google sign-in is intentionally scheduled after core testing, but its
account model and authentication boundaries should be considered during
the initial architecture.

------------------------------------------------------------------------

## 15. Important Decisions to Finalize Before Development

The following institutional rules affect the database and workflows and
should be confirmed before implementation:

1.  Is the academic structure semester-based, year-based or both?
2.  Can one teacher teach multiple departments, courses, classes and
    subjects?
3.  Is attendance recorded once per day, per subject or per period?
4.  Who can approve attendance corrections?
5.  Can a student have one mentor only, or multiple mentors?
6.  Can a mentor be assigned students from more than one department?
7.  Who approves student suspension, withdrawal and restoration?
8.  What exactly should a suspended student's portal access allow?
9.  Are salaries only displayed, or should the system also process
    payroll?
10. Which payment gateway will be used?
11. What are the hall-ticket eligibility rules?
12. Who enters and approves examination marks?
13. Should parents / guardians receive a separate login?
14. Are multiple campuses or institutions expected in the future?

These are configuration and policy decisions, not merely UI choices.

------------------------------------------------------------------------

## 16. Recommended Initial Release Scope

For the first working release, prioritize:

-   Login and role-based access
-   Principal / Administration dashboard
-   Department, programme and class management
-   Student and staff management
-   HOD dashboard
-   Teacher assignments and attendance
-   Syllabus progress
-   Mentor appointment and assigned-student view
-   Student profile, timetable and attendance
-   Audit logging

Add examination results, hall tickets, fee payments and external
integrations after the foundational workflows are reliable.

This approach reduces implementation risk and gives the institution a
usable system earlier.

------------------------------------------------------------------------

## 17. Final Project Summary

The proposed Student Management & Academic Administration Portal is a
centralized, multi-department system with six major user groups:
Principal, Administration, HOD, Teacher / Faculty, Mentor and Student.

The Principal and Administration control institutional configuration and
sensitive student/staff actions. HODs manage their own departments.
Teachers handle assigned classes, subjects, syllabus and attendance.
Faculty members appointed as mentors receive an additional Mentor
workspace. Students access only their own academic, attendance,
examination and financial information.

The recommended architecture uses a React + TypeScript frontend, Java
Spring Boot backend, PostgreSQL database and REST APIs, with
server-enforced role and record-level authorization. Google sign-in and
payment services are integrated after the core application has been
tested.

The most important design requirements are:

-   One centralized source of truth for institutional records.
-   Strict role and department-level access control.
-   Clear student status and visibility rules.
-   Reliable attendance, examination and payment workflows.
-   Historical record preservation.
-   Audit trails for sensitive actions.
-   Phased development and comprehensive testing.

**This document is the initial architecture and functional blueprint.**
The final database schema, API contracts, screens and approval rules
should be refined with the institution's actual academic and
administrative policies before implementation.

------------------------------------------------------------------------

## 18. Phase 1 Implementation Guide (Login, SQLite & Student Affairs API)

The Phase 1 authentication system and Administration API are implemented under `backend/` (Python + FastAPI + SQLite) and `frontend/` (React + TypeScript + Vite).

### 18.1 Running the Backend (Python + FastAPI + SQLite)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

-   SQLite database file: `backend/bethlehem_portal.db` (auto-created and seeded on first startup).
-   Interactive API docs (Swagger): `http://127.0.0.1:8000/docs`

### 18.2 Running the Frontend (TypeScript + React + Vite)

```bash
cd frontend
npm install
npm run dev
```

-   Frontend URL: `http://localhost:5173`
-   Public role selection: `/` (`Students`, `Staffs & Parents`)
-   Hidden Student Affairs Admin login: `/student-affairs`

### 18.3 Seeded Development Credentials

-   **Hidden Student Affairs Admin (`/student-affairs`):** `student.affairs` / `Affairs@2026`
-   **Student Simple Dev Login (`/student-login`):** `BET24CS001` / `student123` (Google Dev Email: `aarav.thomas@bethlehem.edu`)
-   **Faculty Login (`/staff-parent-login` -> Faculty):** `FAC101` / `faculty123` (Biometric punching machine status: `PENDING_SETUP`)
-   **Parent Login (`/staff-parent-login` -> Parents):** Reg No `BET24CS001` / DOB `2005-08-15` (or `15-08-2005`)

### 18.4 Pending Hardware & External Integrations

-   **Faculty Biometric Punching Machine:** Schema and Admin API (`PATCH /api/v1/admin/faculty/{staff_code}/biometric`) are implemented; hardware device connector will be configured later.
-   **Live Google OAuth:** Configure `GOOGLE_CLIENT_ID` in `backend/.env` and set `DEV_SIMPLE_STUDENT_LOGIN=false` for production.
