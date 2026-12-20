---
name: review-plan
description: Guidelines and checklist for reviewing implementation plans consistently.
---

# Review Plan Skill

When reviewing an implementation plan for a project, follow these checklist items systematically. Your goal is to provide a comprehensive, rigorous review comparing the plan to the project's goals, standards, and required components.

## 1. Goal and Product Alignment
- [ ] **Business/Product Goals**: Does the plan directly address the core objectives described by the user?
- [ ] **Cross-Reference Product Documentation**: Does the plan align with existing business mission, vision, and strategy, product roadmaps, requirements documents, or user stories without conflicting with established business rules or product visions?
- [ ] **Scope Creep**: Are the proposed changes localized to the objective, or are there unnecessary tangents?

## 2. Technical Standards and Constraints
- [ ] **Coding Conventions**: Does the technical design follow our documented coding conventions?
- [ ] **Pattern Languages**: Does the plan adhere to the pattern languages established in the project (where applicable)?
- [ ] **Cross-Reference Project Documentation**: Does the plan directly conflict with or reinvent patterns established in the project's documentation at all levels (architecture docs, case studies, KIs)? All historical nuances and boundaries must be accounted for.
- [ ] **Documentation Updates**: Does the plan explicitly document the changes required for system documentation, code comments, or user-facing guides? Often missing, ensure it is highlighted if absent!

## 3. Canonical Plan Completeness
Verify that the implementation plan contains the expected core components. A proper plan should follow this canonical structure:
- [ ] **Goal Description / Context**: What the work is and why we are doing it.
- [ ] **User Review Required**: Does the plan explicitly document breaking changes or significant design choices that the user must approve, using markdown alerts (`> [!IMPORTANT]`)?
- [ ] **Plan Visualizations**: Does the plan include appropriate diagrams (e.g. Mermaid sequence diagrams, state transitions, class diagrams) to clarify complex workflows or structural changes for the plan review?
- [ ] **Data-First Design (When Material)**: Before listing components or files, plans that introduce or materially change domain, persisted, shared, or long-lived state must define the data and state model: domain vocabulary; entities/value types and their identities; relationships; source-of-truth versus derived state; lifecycle and invariants; ownership, mutation authority, and concurrency/ordering policy; and any serialization, persistence, migration, or compatibility boundary. Use the smallest useful representation—an ERD for persistent relationships, a type/class diagram for runtime structure, a state diagram for lifecycle, or an ownership/concurrency diagram for shared state. A detailed model is unnecessary for a local, stateless change, but the plan should make that proportionality clear.
- [ ] **Named Core State Structures (When Material)**: Does the plan use exact existing or proposed project symbols for its material types, identifiers, stores, commands, and queries? When a core structure's shape decides identity, legal state variants, a required relationship, a persistence or wire contract, a mutation boundary, or concurrency isolation, does the plan include a compact target-language declaration containing only the detail needed to review that decision? Do not require generic pseudocode or an implementation-like declaration when the named model and diagram already make those decisions unambiguous.
- [ ] **Authoritative State and Consumer Projections (When Material)**: Is that data/state model the authority before flowcharts or component lists? For each shared fact, does the plan name one canonical representation and owner, allowed writers, and every consumer's projection or query? Flag a second mutable UI copy unless it is an intentional cache, read model, offline replica, or integration boundary with a stated lifecycle and consistency/invalidation rule. Do not reject independent local presentation state that cannot compete to represent the same domain fact.
- [ ] **Language-Native Representations**: Does the plan use the host language’s capabilities to encode important distinctions and make invalid or ambiguous states harder to represent, rather than relying only on comments and conventions? For example, Swift may use value types, enums with associated values, optionals, typed IDs, access control, and actor isolation; TypeScript may use discriminated unions, readonly data, and project-established opaque/brand types. Keep runtime validation at untrusted boundaries and avoid ceremonial wrappers when the language cannot enforce a meaningful rule.
- [ ] **Proposed Changes**: The specific code changes, grouped by components or files.
- [ ] **Documentation Changes**: What documentation (architecture docs in c4/mermaid/*.md, etc.) updates should be made to keep the system documentation in sync with the changes.
- [ ] **Verification Plan**: Must include both automated and manual tests. The plan should indicate that the user is NOT asked to perform manual verification until the entire plan is complete and all automated tests are passing. (Exceptions are permitted if the AI specifically needs the user to test a tricky component early, but this is never a substitute for diligently developing automated tests and getting them passing).

## 4. Development Methodology
- [ ] **Spec-Driven Development (TDD)**: Reinforce that development must follow spec-driven development using a strict Red-Green cycle. Point out anywhere in the verification plan that lacks automated tests for the feature.
- [ ] **Pre-Implementation Test Matrix Enumeration**: Before any code is written, the plan must instruct the implementor to:
  1. **Enumerate an exhaustive red/green test matrix** derived directly from the plan's specification. Every expected behavior, input variation, and state transition described in the plan should map to at least one test case.
  2. **Organize tests in nested test suites** that mirror the component/feature hierarchy of the plan (e.g., `describe FeatureX > describe SubBehaviorY > it("handles edge case Z")`).
  3. **Red-team the spec and implementation** — actively probe for missing edge cases, boundary conditions, error paths, race conditions, and implicit assumptions that the plan doesn't explicitly address. Add test cases for every gap discovered.
  4. **Plan for code coverage measurement** — the plan should specify a target coverage threshold and instruct the implementor to run coverage analysis to verify that no spec'd behavior is left untested.
- [ ] **Implementation Instructions**: Does the plan explicitly instruct the executing AI or engineer to query and reference the project's coding standards and related documentation files during implementation?

## 5. The "Two Hard Problems" in CS
Address naming and caching explicitly, as they are historically the source of the most challenging bugs and technical debt:
- [ ] **Naming Things**: Are the proposed names for new components, files, functions, variables, and API endpoints clear, consistent with existing conventions, and accurately descriptive of their purpose? If the plan introduces new concepts, are the names chosen carefully to avoid ambiguity?
- [ ] **Cache Invalidation**: Does the plan introduce or interact with any caching layers? If so, are the cache invalidation strategies, TTLs, and cache coherence mechanisms explicitly planned out and documented?

## 6. Red-Teaming the Plan
Aggressively review the plan for robustness by checking the following:
- [ ] **Internal Consistency**: Is the plan logically sound and internally consistent from end-to-end?
- [ ] **Comprehensiveness (No Glossing Over)**: Does the plan skip or gloss over foreseeable details that will become blockers during implementation? While some minor things must be figured out at runtime, all foreseeable architectural specifics or known edge-cases must be clarified in the text.
- [ ] **Cross-Referencing**: Where details depend on other components, are they properly cross-referenced against the rest of the plan or existing system documentation?
- [ ] **Anticipation of Failure Modes** Reading the plan, can you anticipate any failures in execution we will have due to lack of planning?

## 7. Output and Action
Present your review as a structured response identifying any missing pieces or areas of misalignment based on this checklist. **Most importantly, DO NOT just ask the user if they want to update the plan.** After summarizing the audit, proactively patch the `implementation_plan.md` file (or relevant plan document) to fix all the methodological gaps and discrepancies you identified.
