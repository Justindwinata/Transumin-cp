'use client';

import { useEffect, useState } from 'react';
import { opsApi } from '../../lib/ops-api';
import { passengerApi } from '../../lib/passenger-api';
import { LoginView, RoleAwareNavigation } from './auth-ui';
import { NetworkMap } from './network-map';
import type {
  ImpactView,
  OperatorPrincipal,
  ScenarioView,
  SimulationRunView,
  NetworkSnapshotView,
  NetworkStateEntityView,
  ScenarioSummary,
  RunSummary,
} from '../../lib/ops';

export function OpsDashboard({
  view,
  scenarioId,
  runId,
}: {
  view: 'network' | 'scenarios' | 'experiments' | 'scenario';
  scenarioId?: string;
  runId?: string;
}) {
  const [principal, setPrincipal] = useState<OperatorPrincipal | null>(null);
  const [authState, setAuthState] = useState<
    'loading' | 'login' | 'denied' | 'unavailable' | 'ready'
  >('loading');
  const [scenario, setScenario] = useState<ScenarioView | null>(null);
  const [snapshotId, setSnapshotId] = useState('');
  const [snapshotInput, setSnapshotInput] = useState('');
  const [defaultSnapshotError, setDefaultSnapshotError] = useState('');
  const [snapshot, setSnapshot] = useState<NetworkSnapshotView | null>(null);
  const [entities, setEntities] = useState<NetworkStateEntityView[] | null>(
    null,
  );
  const [run, setRun] = useState<SimulationRunView | null>(null);
  const [impact, setImpact] = useState<ImpactView | null>(null);
  const [error, setError] = useState('');
  const [scenarios, setScenarios] = useState<ScenarioSummary[]>([]);
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [experimentsState, setExperimentsState] = useState('');
  const [nextScenarioCursor, setNextScenarioCursor] = useState<string | null>(
    null,
  );
  const [nextRunCursor, setNextRunCursor] = useState<string | null>(null);
  const [selectedRunIds, setSelectedRunIds] = useState<string[]>([]);
  const [compare, setCompare] = useState<ImpactView[] | null>(null);
  const [actionEntityId, setActionEntityId] = useState('');
  const [actionReason, setActionReason] = useState('');
  const [newScenarioName, setNewScenarioName] = useState('');
  const [mutationBusy, setMutationBusy] = useState(false);
  const [savedScenarioId, setSavedScenarioId] = useState('');
  const [createdRunId, setCreatedRunId] = useState('');
  const [scenarioRoute, setScenarioRoute] = useState('');
  const [scenarioCatalog, setScenarioCatalog] = useState<Awaited<
    ReturnType<typeof opsApi.operatorCatalog>
  > | null>(null);
  const [catalogError, setCatalogError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    opsApi
      .me(controller.signal)
      .then((user) => {
        if (
          !user.roles.some(
            (role) => role === 'RESEARCHER_OPERATOR' || role === 'ADMIN',
          )
        ) {
          setAuthState('denied');
          return;
        }
        setPrincipal(user);
        setAuthState('ready');
      })
      .catch((cause: Error & { status?: number }) =>
        setAuthState(
          cause.status === 401
            ? 'login'
            : cause.status === 403
              ? 'denied'
              : 'unavailable',
        ),
      );
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (authState !== 'ready' || runId || view === 'experiments') return;
    let active = true;
    void passengerApi
      .config()
      .then(({ network_snapshot_id }) => {
        if (!active) return;
        setSnapshotId((current) => current || network_snapshot_id);
        setSnapshotInput((current) => current || network_snapshot_id);
      })
      .catch(() => {
        if (active)
          setDefaultSnapshotError(
            'Snapshot bawaan belum tersedia. Masukkan ID snapshot jaringan untuk melanjutkan.',
          );
      });
    return () => {
      active = false;
    };
  }, [authState, view, runId]);

  useEffect(() => {
    if (authState !== 'ready' || view !== 'scenarios' || !snapshotId) return;
    const controller = new AbortController();
    void opsApi
      .operatorCatalog(
        snapshotId,
        scenarioRoute || undefined,
        controller.signal,
      )
      .then((value) => {
        if (!controller.signal.aborted)
          setScenarioCatalog((current) =>
            scenarioRoute && current
              ? { ...value, routes: current.routes }
              : value,
          );
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setCatalogError(
            'Daftar ruas gagal dimuat. Periksa snapshot atau muat ulang.',
          );
      });
    return () => controller.abort();
  }, [authState, view, snapshotId, scenarioRoute]);

  useEffect(() => {
    if (authState !== 'ready') return;
    let active = true;
    const controller = new AbortController();
    const tasks: Promise<unknown>[] = [];
    if (view === 'scenarios')
      tasks.push(
        opsApi
          .listScenarios({ limit: 25 }, controller.signal)
          .then((page) => {
            if (!active) return;
            setScenarios(page.data);
            setNextScenarioCursor(page.nextCursor);
          })
          .catch((cause: Error) => {
            if (active) setError(cause.message);
          }),
      );
    if (view === 'experiments')
      tasks.push(
        opsApi
          .listRuns({ limit: 25 }, controller.signal)
          .then((page) => {
            if (!active) return;
            setRuns(page.data);
            setNextRunCursor(page.nextCursor);
          })
          .catch((cause: Error) => {
            if (active) setError(cause.message);
          }),
        opsApi
          .listExperiments({ limit: 25 }, controller.signal)
          .then((page) => {
            if (active)
              setExperimentsState(
                page.availability ??
                  `${page.data.length} stored experiment records`,
              );
          })
          .catch((cause: Error) => {
            if (active) setExperimentsState(cause.message);
          }),
      );
    if (view === 'scenario' && scenarioId)
      tasks.push(
        opsApi
          .scenario(scenarioId, controller.signal)
          .then((value) => {
            if (active) setScenario(value);
          })
          .catch((cause: Error) => {
            if (active) setError(cause.message);
          }),
      );
    if (view === 'network' && snapshotId)
      tasks.push(
        Promise.all([
          opsApi.networkSnapshot(snapshotId, controller.signal),
          opsApi.networkState(snapshotId, controller.signal),
        ])
          .then(([meta, state]) => {
            if (!active) return;
            setSnapshot(meta);
            setEntities(state.entities);
          })
          .catch((cause: Error) => {
            if (active) setError(cause.message);
          }),
      );
    if ((view === 'experiments' || view === 'network') && runId)
      tasks.push(
        opsApi
          .run(runId, controller.signal)
          .then((value) => {
            if (!active) return;
            setRun(value);
            if (value.status === 'COMPLETED')
              return opsApi
                .runImpact(value.simulation_run_id, controller.signal)
                .then((value) => {
                  if (active) setImpact(value);
                });
            return undefined;
          })
          .catch((cause: Error) => {
            if (active) setError(cause.message);
          }),
      );
    return () => {
      active = false;
      controller.abort();
      void Promise.allSettled(tasks);
    };
  }, [authState, view, scenarioId, runId, snapshotId]);

  async function loadMoreScenarios() {
    if (!nextScenarioCursor) return;
    try {
      const page = await opsApi.listScenarios({
        limit: 25,
        cursor: nextScenarioCursor,
      });
      setScenarios((current) => [...current, ...page.data]);
      setNextScenarioCursor(page.nextCursor);
    } catch (cause) {
      setError((cause as Error).message);
    }
  }

  async function loadMoreRuns() {
    if (!nextRunCursor) return;
    try {
      const page = await opsApi.listRuns({ limit: 25, cursor: nextRunCursor });
      setRuns((current) => [...current, ...page.data]);
      setNextRunCursor(page.nextCursor);
    } catch (cause) {
      setError((cause as Error).message);
    }
  }

  async function createScenario(event: React.FormEvent) {
    event.preventDefault();
    if (!actionEntityId || !actionReason || !newScenarioName.trim()) {
      setError('Pilih ruas dan isi nama serta alasan gangguan.');
      return;
    }
    setMutationBusy(true);
    try {
      const saved = await opsApi.createScenario({
        name: newScenarioName.trim(),
        description: '',
        actions: [
          {
            mobility_entity_id: actionEntityId.trim(),
            action_type: 'BLOCK_ENTITY',
            reason: actionReason.trim(),
          },
        ],
      });
      setSavedScenarioId(saved.scenario_id);
      setScenarios((current) => [saved, ...current]);
      setNewScenarioName('');
      setActionEntityId('');
      setActionReason('');
      setError('');
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setMutationBusy(false);
    }
  }

  async function runComparison() {
    if (selectedRunIds.length !== 2) {
      setError('Select exactly two completed runs to compare.');
      return;
    }
    try {
      setCompare(await opsApi.compareImpacts(selectedRunIds));
      setError('');
    } catch (cause) {
      setError((cause as Error).message);
    }
  }

  async function createRun(scenarioIdValue: string, snapshotIdValue: string) {
    if (!snapshotIdValue.trim()) {
      setError('Data jaringan belum tersedia.');
      return;
    }
    setMutationBusy(true);
    try {
      const created = await opsApi.createRun(
        scenarioIdValue,
        { network_snapshot_id: snapshotIdValue.trim(), configuration: {} },
        crypto.randomUUID(),
      );
      setCreatedRunId(created.simulation_run_id);
      setError('');
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setMutationBusy(false);
    }
  }

  if (authState === 'loading')
    return (
      <main className="ops-auth-state" role="status">
        Checking operator session…
      </main>
    );
  if (authState === 'login') return <LoginView />;
  if (authState === 'denied')
    return (
      <main className="ops-auth-state">
        <h1>Access denied</h1>
        <p>RESEARCHER_OPERATOR or ADMIN role required.</p>
      </main>
    );
  if (authState === 'unavailable')
    return (
      <main className="ops-auth-state">
        <h1>Operator access unavailable</h1>
        <p>Could not verify authenticated session. Dashboard data withheld.</p>
      </main>
    );

  const title =
    view === 'network'
      ? 'Peta jaringan'
      : view === 'scenario'
        ? 'Detail simulasi'
        : view === 'scenarios'
          ? 'Simulasi dampak'
          : 'Hasil simulasi';
  return (
    <main className="ops-shell">
      <header className="ops-header">
        <div>
          <p className="ops-eyebrow">TRANSUM-IN / FR-011</p>
          <h1>{title}</h1>
          <p>
            Analisis jaringan dan hasil simulasi berdasarkan snapshot yang
            dipilih.
          </p>
        </div>
        {principal && <RoleAwareNavigation principal={principal} />}
      </header>
      <nav className="ops-nav" aria-label="Operator workspace">
        <a href="/ops/network">Gangguan</a>
        <a
          href="/ops/network?mode=riset"
          aria-current={view === 'network' ? 'page' : undefined}
        >
          Peta jaringan
        </a>
        <a
          href="/ops/scenarios"
          aria-current={
            view === 'scenarios' || view === 'scenario' ? 'page' : undefined
          }
        >
          Simulasi dampak
        </a>
        <a
          href="/ops/experiments"
          aria-current={view === 'experiments' ? 'page' : undefined}
        >
          Hasil simulasi
        </a>
        <a href="/operator-recovery">Analisis banjir</a>
      </nav>
      <div className="ops-grid">
        <section className="ops-map" aria-label="Network map">
          <NetworkMap
            snapshotId={snapshotId || run?.network_snapshot_id || ''}
          />
          <p className="ops-attribution">
            Geometry reflects the selected snapshot&apos;s dataset versions ·
            capped and clipped per request.
          </p>
        </section>
        <aside className="ops-side">
          {error && (
            <p className="ops-form-error" role="alert">
              {error}
            </p>
          )}
          {view === 'network' && (
            <>
              <form
                className="ops-snapshot-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  const next = snapshotInput.trim();
                  if (next === snapshotId) return;
                  setSnapshotId(next);
                  setSnapshot(null);
                  setEntities(null);
                  setError('');
                  setDefaultSnapshotError('');
                }}
              >
                <label htmlFor="snapshot_id">ID snapshot jaringan</label>
                <input
                  id="snapshot_id"
                  name="snapshot_id"
                  required
                  pattern="[0-9a-fA-F-]{36}"
                  value={snapshotInput}
                  onChange={(event) => setSnapshotInput(event.target.value)}
                />
                <button type="submit">Muat snapshot</button>
              </form>
              {defaultSnapshotError && !snapshotId && (
                <p role="status">{defaultSnapshotError}</p>
              )}
              {snapshot && (
                <>
                  <StateBlock
                    title={`Snapshot ${snapshot.status}`}
                    detail={`${snapshot.materialized_state_count} materialized states · ${snapshot.processing_version} · cutoff ${snapshot.state_cutoff_at}`}
                  />
                  <p className="ops-meta">
                    Fingerprint {snapshot.fingerprint} · datasets{' '}
                    {snapshot.dataset_version_ids.join(', ')}
                  </p>
                  {entities?.length === 0 ? (
                    <StateBlock
                      title="No state coverage"
                      detail="This snapshot has no materialized state entities."
                    />
                  ) : (
                    entities?.map((entity) => (
                      <article
                        className="ops-action"
                        key={entity.mobility_entity_id}
                      >
                        <strong>{entity.mobility_entity_id}</strong>
                        <p>
                          {entity.availability} · {entity.evidence_type} ·{' '}
                          {entity.freshness_status}
                        </p>
                        <small>
                          {entity.provenance_ref} · observed{' '}
                          {entity.observed_at}
                        </small>
                      </article>
                    ))
                  )}
                </>
              )}
            </>
          )}
          {view === 'scenarios' && (
            <>
              <form className="ops-snapshot-form" onSubmit={createScenario}>
                <h2>Buat skenario</h2>
                <p>Uji dampak jika satu ruas ditutup.</p>
                <label htmlFor="scenario_route">Trayek</label>
                <select
                  id="scenario_route"
                  value={scenarioRoute}
                  onChange={(event) => {
                    setScenarioRoute(event.target.value);
                    setActionEntityId('');
                    setCatalogError('');
                    setScenarioCatalog((value) =>
                      value ? { ...value, segments: [] } : null,
                    );
                  }}
                >
                  <option value="">Pilih trayek</option>
                  {scenarioCatalog?.routes.map((route) => (
                    <option key={route.id} value={route.id}>
                      {route.code} {route.name}
                    </option>
                  ))}
                </select>
                <label htmlFor="action_entity_id">Ruas terdampak</label>
                <select
                  id="action_entity_id"
                  required
                  value={actionEntityId}
                  disabled={!scenarioCatalog?.segments.length}
                  onChange={(event) => setActionEntityId(event.target.value)}
                >
                  <option value="">Pilih ruas</option>
                  {scenarioCatalog?.segments.map((segment) => (
                    <option key={segment.id} value={segment.mobility_entity_id}>
                      {segment.from} → {segment.to} · Arah{' '}
                      {segment.direction + 1}
                    </option>
                  ))}
                </select>
                {(catalogError || defaultSnapshotError) && (
                  <p role="status">{catalogError || defaultSnapshotError}</p>
                )}
                <details>
                  <summary>Detail jaringan</summary>
                  <p>Snapshot {snapshotId || 'belum tersedia'}</p>
                  {actionEntityId && <p>Entitas ruas {actionEntityId}</p>}
                </details>
                <label htmlFor="new_scenario_name">Nama skenario</label>
                <input
                  id="new_scenario_name"
                  required
                  minLength={1}
                  maxLength={120}
                  value={newScenarioName}
                  onChange={(event) => setNewScenarioName(event.target.value)}
                />
                <label htmlFor="action_reason">Alasan</label>
                <input
                  id="action_reason"
                  required
                  minLength={1}
                  maxLength={500}
                  value={actionReason}
                  onChange={(event) => setActionReason(event.target.value)}
                />
                <button disabled={mutationBusy} type="submit">
                  {mutationBusy ? 'Menyimpan…' : 'Simpan skenario'}
                </button>
              </form>
              {savedScenarioId && (
                <p className="ops-state" role="status">
                  Skenario disimpan.{' '}
                  <a href={`/ops/scenarios/${savedScenarioId}`}>
                    Lanjut ke simulasi
                  </a>
                </p>
              )}
              <h2>Skenario tersimpan</h2>
              {scenarios.length === 0 ? (
                <StateBlock
                  title="Belum ada skenario"
                  detail="Pilih trayek dan ruas untuk membuat skenario pertama."
                />
              ) : (
                scenarios.map((item) => (
                  <article className="ops-action" key={item.scenario_id}>
                    <a href={`/ops/scenarios/${item.scenario_id}`}>
                      <strong>{item.name}</strong>
                    </a>
                    <p>
                      {item.status} · v{item.version} · {item.action_count} ruas
                      · {item.run_count} simulasi
                    </p>
                    <p>{item.description}</p>
                    <small>{item.created_at}</small>
                  </article>
                ))
              )}
              {nextScenarioCursor && (
                <button type="button" onClick={() => void loadMoreScenarios()}>
                  Muat skenario lain
                </button>
              )}
            </>
          )}
          {view === 'experiments' && (
            <>
              <StateBlock
                title="Arsip eksperimen penelitian"
                detail={
                  experimentsState === 'EXPERIMENT_SCHEMA_NOT_INSTALLED'
                    ? 'Arsip eksperimen belum tersedia pada instalasi ini. Hasil simulasi dapat dibuka di bawah.'
                    : experimentsState || 'Memeriksa ketersediaan arsip…'
                }
              />
              <h2>Hasil simulasi</h2>
              <p className="ops-meta">
                Runs are SIMULATED engine outputs, not full research
                experiments.
              </p>
              {runs.length === 0 ? (
                <StateBlock
                  title="No runs"
                  detail="Create a run from scenario detail with an explicit snapshot ID."
                />
              ) : (
                runs.map((item) => (
                  <article className="ops-action" key={item.simulation_run_id}>
                    <label>
                      <input
                        type="checkbox"
                        disabled={
                          item.status !== 'COMPLETED' ||
                          (!selectedRunIds.includes(item.simulation_run_id) &&
                            selectedRunIds.length >= 2)
                        }
                        checked={selectedRunIds.includes(
                          item.simulation_run_id,
                        )}
                        onChange={(event) =>
                          setSelectedRunIds((current) =>
                            event.target.checked
                              ? [...current, item.simulation_run_id]
                              : current.filter(
                                  (id) => id !== item.simulation_run_id,
                                ),
                          )
                        }
                      />
                      {item.scenario_name} · {item.status}
                    </label>
                    <details>
                      <summary>Detail simulasi</summary>
                      <p>Run {item.simulation_run_id}</p>
                      <p>Snapshot {item.network_snapshot_id}</p>
                    </details>
                    <a href={`/ops/experiments?run=${item.simulation_run_id}`}>
                      Buka hasil
                    </a>
                  </article>
                ))
              )}
              {nextRunCursor && (
                <button type="button" onClick={() => void loadMoreRuns()}>
                  More runs
                </button>
              )}
              <button
                type="button"
                disabled={selectedRunIds.length !== 2}
                onClick={() => void runComparison()}
              >
                Bandingkan dua simulasi
              </button>
              {compare && (
                <section className="ops-state">
                  <h2>Perbandingan hasil simulasi</h2>
                  {compare.map((item, index) => (
                    <div key={item.impact_id}>
                      <strong>Simulasi {index + 1}</strong>
                      <dl>
                        {Object.entries(item.metrics ?? {}).map(
                          ([key, value]) => (
                            <div key={key}>
                              <dt>
                                {(
                                  {
                                    directly_exposed: 'Entitas terpapar',
                                    confirmed_unavailable:
                                      'Tidak tersedia terkonfirmasi',
                                    components_before:
                                      'Komponen jaringan sebelum',
                                    components_after:
                                      'Komponen jaringan sesudah',
                                    connectivity_loss:
                                      'Kehilangan konektivitas',
                                    isolated_entities: 'Entitas terisolasi',
                                    affected_routes: 'Trayek terdampak',
                                    affected_segments: 'Ruas terdampak',
                                    unresolved_entities:
                                      'Entitas belum terpetakan',
                                    runtime_ms: 'Waktu proses (ms)',
                                  } as Record<string, string>
                                )[key] ?? key.replaceAll('_', ' ')}
                              </dt>
                              <dd>{value}</dd>
                            </div>
                          ),
                        )}
                      </dl>
                      <details>
                        <summary>Sumber perhitungan</summary>
                        <p>ID simulasi: {selectedRunIds[index]}</p>
                        <p>{item.provenance.references.join(', ')}</p>
                      </details>
                    </div>
                  ))}
                </section>
              )}
            </>
          )}
          {view === 'scenario' &&
            (scenario ? (
              <>
                <ScenarioDetails value={scenario} />
                <RunCreator
                  defaultSnapshotId={snapshotId}
                  busy={mutationBusy}
                  onCreate={(snapshotIdValue) =>
                    void createRun(scenario.scenario_id, snapshotIdValue)
                  }
                />
                {createdRunId && (
                  <p className="ops-state" role="status">
                    Simulasi dibuat.{' '}
                    <a href={`/ops/experiments?run=${createdRunId}`}>
                      Buka hasil simulasi
                    </a>
                  </p>
                )}
              </>
            ) : (
              <StateBlock
                title={error ? 'Scenario read failed' : 'Scenario required'}
                detail={
                  error ||
                  'Open /ops/scenarios/[id] with an existing scenario ID.'
                }
              />
            ))}
          {(view === 'experiments' || view === 'network') &&
            runId &&
            (run ? (
              <RunDetails value={run} impact={impact} />
            ) : (
              <StateBlock
                title={error ? 'Run read failed' : 'Loading run'}
                detail={error || 'Loading authoritative run state…'}
              />
            ))}
        </aside>
      </div>
    </main>
  );
}

function RunCreator({
  busy,
  onCreate,
  defaultSnapshotId,
}: {
  busy: boolean;
  defaultSnapshotId: string;
  onCreate: (snapshotId: string) => void;
}) {
  const [override, setOverride] = useState<string | null>(null);
  const snapshotId = override ?? defaultSnapshotId;
  return (
    <form
      className="ops-snapshot-form"
      onSubmit={(event) => {
        event.preventDefault();
        onCreate(snapshotId);
      }}
    >
      <h2>Jalankan simulasi</h2>
      <details>
        <summary>Data jaringan</summary>
        <label htmlFor="run_snapshot_id">ID snapshot jaringan</label>
        <input
          id="run_snapshot_id"
          value={snapshotId}
          onChange={(event) => setOverride(event.target.value)}
        />
      </details>
      <button disabled={busy || !snapshotId.trim()} type="submit">
        {busy ? 'Menjalankan…' : 'Jalankan simulasi'}
      </button>
    </form>
  );
}

function StateBlock({ title, detail }: { title: string; detail: string }) {
  return (
    <section className="ops-state">
      <span className="ops-state-mark">!</span>
      <h2>{title}</h2>
      <p>{detail}</p>
    </section>
  );
}
function ScenarioDetails({ value }: { value: ScenarioView }) {
  return (
    <section className="ops-state">
      <p className="ops-eyebrow">SCENARIO · {value.status}</p>
      <h2>{value.name}</h2>
      <p>{value.description}</p>
      <dl>
        <dt>Version</dt>
        <dd>{value.version}</dd>
        <dt>Actions</dt>
        <dd>{value.actions.length}</dd>
      </dl>
      {value.actions.map((action, index) => (
        <article
          className="ops-action"
          key={`${action.mobility_entity_id}-${index}`}
        >
          <strong>
            {action.action_type} · {action.mobility_entity_id}
          </strong>
          <p>{action.reason}</p>
          <small>Availability: {action.availability ?? 'not specified'}</small>
        </article>
      ))}
    </section>
  );
}
function RunDetails({
  value,
  impact,
}: {
  value: SimulationRunView;
  impact: ImpactView | null;
}) {
  return (
    <section className="ops-state">
      <p className="ops-eyebrow">SIMULATION RUN · {value.status}</p>
      <h2>{value.simulation_run_id}</h2>
      <p>Snapshot {value.network_snapshot_id}</p>
      {value.failure_code && <p>Failure code: {value.failure_code}</p>}
      {impact?.metrics ? (
        <dl>
          {Object.entries(impact.metrics).map(([key, metric]) => (
            <div key={key}>
              <dt>{key.replaceAll('_', ' ')}</dt>
              <dd>{metric}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p>
          {value.status === 'COMPLETED'
            ? 'Impact metrics unavailable.'
            : 'Metrics withheld until run completes.'}
        </p>
      )}
    </section>
  );
}
