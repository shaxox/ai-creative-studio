/**
 * Migration 001 — Initial Schema
 *
 * Creates all core tables for the Flowman persistence layer.
 */

import type { DatabaseSync } from 'node:sqlite';
import type { Migration } from './types.js';

export const migration001: Migration = {
  version: 1,
  name: 'initial_schema',
  up: (db: DatabaseSync) => {
    // Project
    db.exec(`
      CREATE TABLE project (
        id             TEXT PRIMARY KEY,
        title          TEXT NOT NULL,
        prompt         TEXT NOT NULL,
        targetDuration REAL NOT NULL,
        status         TEXT NOT NULL DEFAULT 'draft',
        visualStyle    TEXT,
        voiceProfile   TEXT,
        musicStyle     TEXT,
        script         TEXT,
        version        INTEGER NOT NULL DEFAULT 1,
        createdAt      TEXT NOT NULL,
        updatedAt      TEXT NOT NULL
      )
    `);

    // Scenes
    db.exec(`
      CREATE TABLE scene (
        id          TEXT PRIMARY KEY,
        projectId   TEXT NOT NULL REFERENCES project(id) ON DELETE CASCADE,
        index_num   INTEGER NOT NULL,
        title       TEXT NOT NULL DEFAULT '',
        description TEXT NOT NULL DEFAULT '',
        status      TEXT NOT NULL DEFAULT 'planned',
        createdAt   TEXT NOT NULL,
        updatedAt   TEXT NOT NULL
      )
    `);
    db.exec('CREATE INDEX idx_scene_project ON scene(projectId)');

    // Shots
    db.exec(`
      CREATE TABLE shot (
        id              TEXT PRIMARY KEY,
        sceneId         TEXT NOT NULL REFERENCES scene(id) ON DELETE CASCADE,
        index_num       INTEGER NOT NULL,
        description     TEXT NOT NULL DEFAULT '',
        duration        REAL NOT NULL DEFAULT 0,
        startTime       REAL NOT NULL DEFAULT 0,
        status          TEXT NOT NULL DEFAULT 'pending',
        cameraAngle     TEXT,
        transition      TEXT NOT NULL DEFAULT 'cut',
        prompt          TEXT NOT NULL DEFAULT '',
        negativePrompt  TEXT,
        seed            INTEGER,
        createdAt       TEXT NOT NULL,
        updatedAt       TEXT NOT NULL
      )
    `);
    db.exec('CREATE INDEX idx_shot_scene ON shot(sceneId)');

    // Assets (project-level)
    db.exec(`
      CREATE TABLE asset (
        id          TEXT PRIMARY KEY,
        projectId   TEXT NOT NULL REFERENCES project(id) ON DELETE CASCADE,
        type        TEXT NOT NULL,
        name        TEXT NOT NULL,
        status      TEXT NOT NULL DEFAULT 'pending',
        filePath    TEXT,
        previewUrl  TEXT,
        metadata    TEXT,
        version     INTEGER NOT NULL DEFAULT 1,
        createdAt   TEXT NOT NULL,
        updatedAt   TEXT NOT NULL,
        generatedAt TEXT,
        error       TEXT
      )
    `);
    db.exec('CREATE INDEX idx_asset_project ON asset(projectId)');
    db.exec('CREATE INDEX idx_asset_type ON asset(type)');

    // Asset references
    db.exec(`
      CREATE TABLE asset_ref (
        id       TEXT PRIMARY KEY,
        assetId  TEXT NOT NULL REFERENCES asset(id) ON DELETE CASCADE,
        role     TEXT NOT NULL,
        sceneId  TEXT,
        shotId   TEXT
      )
    `);
    db.exec('CREATE INDEX idx_asset_ref_asset ON asset_ref(assetId)');
    db.exec('CREATE INDEX idx_asset_ref_shot ON asset_ref(shotId)');

    // Workflows
    db.exec(`
      CREATE TABLE workflow (
        id        TEXT PRIMARY KEY,
        projectId TEXT NOT NULL REFERENCES project(id) ON DELETE CASCADE,
        name      TEXT NOT NULL DEFAULT 'Default',
        version   INTEGER NOT NULL DEFAULT 1,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      )
    `);
    db.exec('CREATE INDEX idx_workflow_project ON workflow(projectId)');

    // Workflow nodes
    db.exec(`
      CREATE TABLE workflow_node (
        id         TEXT PRIMARY KEY,
        workflowId TEXT NOT NULL REFERENCES workflow(id) ON DELETE CASCADE,
        type       TEXT NOT NULL,
        label      TEXT NOT NULL DEFAULT '',
        positionX  REAL NOT NULL DEFAULT 0,
        positionY  REAL NOT NULL DEFAULT 0,
        data       TEXT,
        createdAt  TEXT NOT NULL
      )
    `);
    db.exec('CREATE INDEX idx_wfnode_workflow ON workflow_node(workflowId)');

    // Workflow edges
    db.exec(`
      CREATE TABLE workflow_edge (
        id           TEXT PRIMARY KEY,
        workflowId   TEXT NOT NULL REFERENCES workflow(id) ON DELETE CASCADE,
        source       TEXT NOT NULL,
        sourceHandle TEXT NOT NULL DEFAULT 'default',
        target       TEXT NOT NULL,
        targetHandle TEXT NOT NULL DEFAULT 'default'
      )
    `);
    db.exec('CREATE INDEX idx_wfedge_workflow ON workflow_edge(workflowId)');

    // Executions
    db.exec(`
      CREATE TABLE execution (
        id          TEXT PRIMARY KEY,
        workflowId  TEXT NOT NULL,
        projectId   TEXT NOT NULL REFERENCES project(id) ON DELETE CASCADE,
        status      TEXT NOT NULL DEFAULT 'pending',
        progress    INTEGER NOT NULL DEFAULT 0,
        startedAt   TEXT NOT NULL,
        completedAt TEXT,
        error       TEXT
      )
    `);
    db.exec('CREATE INDEX idx_exec_project ON execution(projectId)');

    // Node executions
    db.exec(`
      CREATE TABLE node_execution (
        id              TEXT PRIMARY KEY,
        executionId     TEXT NOT NULL REFERENCES execution(id) ON DELETE CASCADE,
        nodeId          TEXT NOT NULL,
        nodeType        TEXT NOT NULL,
        nodeLabel       TEXT NOT NULL DEFAULT '',
        status          TEXT NOT NULL DEFAULT 'pending',
        progress        INTEGER NOT NULL DEFAULT 0,
        progressMessage TEXT,
        attempts        INTEGER NOT NULL DEFAULT 0,
        startedAt       TEXT,
        completedAt     TEXT,
        inputs          TEXT,
        outputs         TEXT,
        logs            TEXT,
        error           TEXT
      )
    `);
    db.exec('CREATE INDEX idx_nexec_execution ON node_execution(executionId)');
  },
};
