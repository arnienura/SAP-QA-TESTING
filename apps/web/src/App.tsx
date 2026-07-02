import { useEffect, useMemo, useState } from "react";
import {
  ApiPlaygroundOptionsResponse,
  ApiPlaygroundPreset,
  ApiPlaygroundResponse,
  EmployeeTimeQueryResult,
  QueryOption,
  QueryOptionsResponse,
  SafetyRoleAssignment,
  SafetyRoleQueryResult,
  UserProfile,
} from "./types";

type TabId = "leave" | "roles" | "api";

type LeaveQueryState = {
  api: QueryOption["value"];
  userId: string;
  rangeStart: string;
  rangeEnd: string;
};

type ApiParamRow = {
  id: string;
  key: string;
  value: string;
};

type ApiRequestState = {
  path: string;
  accept: string;
  queryParams: ApiParamRow[];
};

function toInputDate(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function formatUiDate(value: string) {
  return new Date(
    value.length === 10 ? `${value}T00:00:00` : value,
  ).toLocaleDateString();
}

function mapToParamRows(queryParams: Record<string, string>): ApiParamRow[] {
  return Object.entries(queryParams).map(([key, value], index) => ({
    id: `${key}-${index}`,
    key,
    value,
  }));
}

function paramRowsToObject(rows: ApiParamRow[]) {
  return rows.reduce<Record<string, string>>((acc, row) => {
    const key = row.key.trim();
    if (!key) {
      return acc;
    }

    acc[key] = row.value;
    return acc;
  }, {});
}

function stringifyBody(body: unknown) {
  if (typeof body === "string") {
    return body;
  }

  return JSON.stringify(body, null, 2);
}

function ProfileCard({
  profile,
  hideEmail = false,
  hideDepartment = false,
}: {
  profile: UserProfile | null;
  hideEmail?: boolean;
  hideDepartment?: boolean;
}) {
  if (!profile) {
    return (
      <article className="stat-card">
        <span>User profile</span>
        <strong>Not returned</strong>
      </article>
    );
  }

  return (
    <article className="stat-card">
      <span>User profile</span>
      <strong>
        {profile.displayName ?? profile.defaultFullName ?? profile.userId}
      </strong>
      <p className="stat-subcopy">User ID: {profile.userId}</p>
      {hideEmail ? null : (
        <p className="stat-subcopy">
          Email: {profile.email ?? "Not available"}
        </p>
      )}
      {hideDepartment ? null : (
        <p className="stat-subcopy">
          Department: {profile.department ?? "Not available"}
        </p>
      )}
    </article>
  );
}

function RoleAssignmentsTable({
  assignments,
}: {
  assignments: SafetyRoleAssignment[];
}) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Source</th>
            <th>Safety role</th>
            <th>Certification type</th>
            <th>Start date</th>
            <th>End date</th>
            <th>Current</th>
            <th>Last modified</th>
          </tr>
        </thead>
        <tbody>
          {assignments.map((assignment) => (
            <tr key={assignment.recordId}>
              <td>{assignment.source}</td>
              <td>
                {assignment.safetyRoleLabel ?? assignment.safetyRoleCode ?? "—"}
                {assignment.safetyRoleCode ? (
                  <small className="table-meta">
                    ({assignment.safetyRoleCode})
                  </small>
                ) : null}
              </td>
              <td>
                {assignment.certificationTypeLabel ??
                  assignment.certificationTypeCode ??
                  "—"}
                {assignment.certificationTypeCode ? (
                  <small className="table-meta">
                    ({assignment.certificationTypeCode})
                  </small>
                ) : null}
              </td>
              <td>{assignment.startDate ?? "—"}</td>
              <td>{assignment.endDate ?? "—"}</td>
              <td>
                <span
                  className={`badge ${assignment.isCurrent ? "badge-live" : "badge-muted"}`}
                >
                  {assignment.isCurrent ? "Current" : "Historical"}
                </span>
              </td>
              <td>{assignment.lastModified ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RoleProfileLine({ profile }: { profile: UserProfile | null }) {
  if (!profile) {
    return <p className="role-profile-line">User details were not returned.</p>;
  }

  return (
    <p className="role-profile-line">
      <strong>{profile.displayName ?? profile.defaultFullName ?? profile.userId}</strong>
      <span>User ID: {profile.userId}</span>
    </p>
  );
}

const now = new Date();
const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0);

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>("leave");
  const [options, setOptions] = useState<QueryOption[]>([]);

  const [leaveQuery, setLeaveQuery] = useState<LeaveQueryState>({
    api: "EmployeeTime",
    userId: "",
    rangeStart: toInputDate(startOfMonth),
    rangeEnd: toInputDate(now),
  });
  const [leaveStatus, setLeaveStatus] = useState("Ready.");
  const [leaveError, setLeaveError] = useState<string | null>(null);
  const [leaveLoading, setLeaveLoading] = useState(false);
  const [leaveResult, setLeaveResult] =
    useState<EmployeeTimeQueryResult | null>(null);
  const [leaveFilter, setLeaveFilter] = useState("");
  const [leaveStatusFilter, setLeaveStatusFilter] = useState("ALL");
  const [leaveTypeFilter, setLeaveTypeFilter] = useState("ALL");

  const [roleUserId, setRoleUserId] = useState("");
  const [roleStatus, setRoleStatus] = useState("Ready.");
  const [roleError, setRoleError] = useState<string | null>(null);
  const [roleLoading, setRoleLoading] = useState(false);
  const [roleResult, setRoleResult] = useState<SafetyRoleQueryResult | null>(
    null,
  );

  const [apiOptions, setApiOptions] =
    useState<ApiPlaygroundOptionsResponse | null>(null);
  const [apiStatus, setApiStatus] = useState("Ready.");
  const [apiError, setApiError] = useState<string | null>(null);
  const [apiLoading, setApiLoading] = useState(false);
  const [apiResponse, setApiResponse] = useState<ApiPlaygroundResponse | null>(
    null,
  );
  const [apiRequest, setApiRequest] = useState<ApiRequestState>({
    path: "/odata/v2/EmployeeTime",
    accept: "application/json",
    queryParams: [
      { id: "format", key: "$format", value: "json" },
      { id: "top", key: "$top", value: "5" },
    ],
  });

  useEffect(() => {
    fetch("/query-options")
      .then((response) => response.json() as Promise<QueryOptionsResponse>)
      .then((data) => setOptions(data.apis))
      .catch(() => setLeaveError("Failed to load query options."));

    fetch("/api-playground/options")
      .then(
        (response) => response.json() as Promise<ApiPlaygroundOptionsResponse>,
      )
      .then((data) => {
        setApiOptions(data);
        if (data.presets.length) {
          loadPreset(data.presets[0]);
        }
      })
      .catch(() => setApiError("Failed to load API testing presets."));
  }, []);

  const filteredLeaveRows = useMemo(() => {
    const rows = leaveResult?.rows ?? [];
    const search = leaveFilter.trim().toLowerCase();

    return rows.filter((row) => {
      const statusMatch =
        leaveStatusFilter === "ALL" || row.approvalStatus === leaveStatusFilter;
      const typeMatch =
        leaveTypeFilter === "ALL" ||
        (row.leaveTypeName ?? row.leaveTypeCode ?? "") === leaveTypeFilter;

      if (!statusMatch || !typeMatch) {
        return false;
      }

      if (!search) {
        return true;
      }

      return [
        row.userId,
        row.approvalStatus,
        row.leaveTypeName,
        row.leaveTypeCode,
        row.comment,
        row.startDate,
        row.endDate,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(search);
    });
  }, [leaveResult, leaveFilter, leaveStatusFilter, leaveTypeFilter]);

  const leaveTypes = useMemo(() => {
    if (!leaveResult) {
      return [];
    }

    return Object.keys(leaveResult.summary.leaveTypeCounts).sort((a, b) =>
      a.localeCompare(b),
    );
  }, [leaveResult]);

  const approvalStatuses = useMemo(() => {
    if (!leaveResult) {
      return [];
    }

    return Object.keys(leaveResult.summary.approvalStatusCounts).sort((a, b) =>
      a.localeCompare(b),
    );
  }, [leaveResult]);

  function loadPreset(preset: ApiPlaygroundPreset) {
    setApiRequest({
      path: preset.path,
      accept: preset.accept,
      queryParams: mapToParamRows(preset.queryParams),
    });
    setApiResponse(null);
    setApiError(null);
    setApiStatus(`Loaded preset: ${preset.title}`);
  }

  async function handleLeaveFetch() {
    setLeaveLoading(true);
    setLeaveError(null);
    setLeaveStatus("Fetching SAP data...");

    try {
      const response = await fetch("/employee-time/query", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(leaveQuery),
      });

      const body = await response.json();

      if (!response.ok) {
        throw new Error(body.message ?? "Request failed.");
      }

      setLeaveResult(body);
      setLeaveStatus(body.message ?? "Query completed.");
    } catch (requestError) {
      const message =
        requestError instanceof Error
          ? requestError.message
          : "Unknown request failure.";
      setLeaveError(message);
      setLeaveStatus("Query failed.");
      setLeaveResult(null);
    } finally {
      setLeaveLoading(false);
    }
  }

  async function handleRoleFetch() {
    if (!roleUserId.trim()) {
      setRoleError("User ID is required for role lookup.");
      setRoleStatus("Missing user ID.");
      return;
    }

    setRoleLoading(true);
    setRoleError(null);
    setRoleStatus("Fetching role data...");

    try {
      const response = await fetch("/safety-role/query", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ userId: roleUserId.trim() }),
      });

      const body = await response.json();

      if (!response.ok) {
        throw new Error(body.message ?? "Role request failed.");
      }

      setRoleResult(body);
      setRoleStatus(body.message ?? "Role query completed.");
    } catch (requestError) {
      const message =
        requestError instanceof Error
          ? requestError.message
          : "Unknown role request failure.";
      setRoleError(message);
      setRoleStatus("Role query failed.");
      setRoleResult(null);
    } finally {
      setRoleLoading(false);
    }
  }

  async function handleApiTest() {
    setApiLoading(true);
    setApiError(null);
    setApiStatus("Sending API test request...");

    try {
      const response = await fetch("/api-playground/request", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          path: apiRequest.path,
          accept: apiRequest.accept,
          queryParams: paramRowsToObject(apiRequest.queryParams),
        }),
      });

      const body = await response.json();

      if (!response.ok) {
        throw new Error(body.message ?? "API test failed.");
      }

      setApiResponse(body);
      setApiStatus(`Received HTTP ${body.status}.`);
    } catch (requestError) {
      const message =
        requestError instanceof Error
          ? requestError.message
          : "Unknown API test failure.";
      setApiError(message);
      setApiStatus("API test failed.");
      setApiResponse(null);
    } finally {
      setApiLoading(false);
    }
  }

  function updateApiParam(id: string, field: "key" | "value", value: string) {
    setApiRequest((current) => ({
      ...current,
      queryParams: current.queryParams.map((row) =>
        row.id === id ? { ...row, [field]: value } : row,
      ),
    }));
  }

  function addApiParamRow() {
    setApiRequest((current) => ({
      ...current,
      queryParams: [
        ...current.queryParams,
        {
          id: `${Date.now()}-${current.queryParams.length}`,
          key: "",
          value: "",
        },
      ],
    }));
  }

  function removeApiParamRow(id: string) {
    setApiRequest((current) => ({
      ...current,
      queryParams: current.queryParams.filter((row) => row.id !== id),
    }));
  }

  return (
    <div className="page-shell">
      <div className="page-accent" />
      <main className="layout">
        <section className="hero">
          <p className="eyebrow">SAP SuccessFactors</p>
          <h1>Leave, roles, and API testing</h1>
          <p className="hero-copy">
            Query leave data, inspect safety-role assignments, and test
            arbitrary SAP OData endpoints from the same authenticated app.
          </p>
        </section>

        <section className="tab-bar" aria-label="Feature tabs">
          <button
            className={`tab-button ${activeTab === "leave" ? "tab-button-active" : ""}`}
            onClick={() => setActiveTab("leave")}
            type="button"
          >
            Leave Query
          </button>
          <button
            className={`tab-button ${activeTab === "roles" ? "tab-button-active" : ""}`}
            onClick={() => setActiveTab("roles")}
            type="button"
          >
            Safety Roles
          </button>
          <button
            className={`tab-button ${activeTab === "api" ? "tab-button-active" : ""}`}
            onClick={() => setActiveTab("api")}
            type="button"
          >
            API Testing
          </button>
        </section>

        {activeTab === "leave" ? (
          <>
            <section className="panel">
              <div className="panel-header">
                <h2>Leave query</h2>
                <span
                  className={`status-pill ${leaveError ? "status-pill-error" : "status-pill-idle"}`}
                >
                  {leaveLoading ? "Running" : leaveStatus}
                </span>
              </div>

              <div className="form-grid">
                <label>
                  <span>API</span>
                  <select
                    value={leaveQuery.api}
                    onChange={(event) =>
                      setLeaveQuery((current) => ({
                        ...current,
                        api: event.target.value as QueryOption["value"],
                      }))
                    }
                  >
                    {(options.length
                      ? options
                      : [{ value: "EmployeeTime", label: "EmployeeTime" }]
                    ).map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  <span>User ID</span>
                  <input
                    value={leaveQuery.userId}
                    onChange={(event) =>
                      setLeaveQuery((current) => ({
                        ...current,
                        userId: event.target.value,
                      }))
                    }
                    placeholder="Leave blank to search all users in range"
                  />
                </label>

                <label>
                  <span>Range start</span>
                  <input
                    type="date"
                    value={leaveQuery.rangeStart}
                    onChange={(event) =>
                      setLeaveQuery((current) => ({
                        ...current,
                        rangeStart: event.target.value,
                      }))
                    }
                  />
                </label>

                <label>
                  <span>Range end</span>
                  <input
                    type="date"
                    value={leaveQuery.rangeEnd}
                    onChange={(event) =>
                      setLeaveQuery((current) => ({
                        ...current,
                        rangeEnd: event.target.value,
                      }))
                    }
                  />
                </label>
              </div>

              <div className="actions">
                <button
                  className="primary-button"
                  type="button"
                  onClick={handleLeaveFetch}
                  disabled={leaveLoading}
                >
                  {leaveLoading ? "Fetching…" : "Fetch"}
                </button>
                <p className="help-copy">
                  If User ID is blank, the backend searches all matching
                  EmployeeTime records in the selected range.
                </p>
              </div>

              {leaveError ? (
                <div className="error-box">{leaveError}</div>
              ) : null}
            </section>

            {leaveResult ? (
              <>
                <section className="panel">
                  <div className="panel-header">
                    <h2>Leave results</h2>
                    <span className="muted-copy">
                      {filteredLeaveRows.length} visible rows
                    </span>
                  </div>

                  <div className="role-profile-block">
                    <RoleProfileLine profile={leaveResult.userProfile} />
                  </div>

                  <div className="filter-grid">
                    <label>
                      <span>Filter results</span>
                      <input
                        value={leaveFilter}
                        onChange={(event) => setLeaveFilter(event.target.value)}
                        placeholder="Search user, status, leave type, dates, comment"
                      />
                    </label>
                    <label>
                      <span>Status filter</span>
                      <select
                        value={leaveStatusFilter}
                        onChange={(event) =>
                          setLeaveStatusFilter(event.target.value)
                        }
                      >
                        <option value="ALL">All</option>
                        {approvalStatuses.map((statusOption) => (
                          <option key={statusOption} value={statusOption}>
                            {statusOption}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      <span>Leave type filter</span>
                      <select
                        value={leaveTypeFilter}
                        onChange={(event) =>
                          setLeaveTypeFilter(event.target.value)
                        }
                      >
                        <option value="ALL">All</option>
                        {leaveTypes.map((typeOption) => (
                          <option key={typeOption} value={typeOption}>
                            {typeOption}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>User ID</th>
                          <th>Start date</th>
                          <th>End date</th>
                          <th>Approval</th>
                          <th>Leave type</th>
                          <th>Hours</th>
                          <th>Days</th>
                          <th>Duration</th>
                          <th>Comment</th>
                          <th>Last modified</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredLeaveRows.map((row) => (
                          <tr key={row.recordId}>
                            <td>{row.userId}</td>
                            <td>{row.startDate ?? "—"}</td>
                            <td>{row.endDate ?? "—"}</td>
                            <td>{row.approvalStatus ?? "—"}</td>
                            <td>
                              {row.leaveTypeName ?? row.leaveTypeCode ?? "—"}
                            </td>
                            <td>{row.quantityInHours ?? "—"}</td>
                            <td>{row.quantityInDays ?? "—"}</td>
                            <td>{row.absenceDurationCategory ?? "—"}</td>
                            <td>{row.comment ?? "—"}</td>
                            <td>{row.lastModified ?? "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="summary-columns">
                    <div>
                      <h3>Approval status</h3>
                      <ul className="summary-list">
                        {Object.entries(
                          leaveResult.summary.approvalStatusCounts,
                        ).map(([key, value]) => (
                          <li key={key}>
                            <span>{key}</span>
                            <strong>{value}</strong>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <h3>Leave types</h3>
                      <ul className="summary-list">
                        {Object.entries(
                          leaveResult.summary.leaveTypeCounts,
                        ).map(([key, value]) => (
                          <li key={key}>
                            <span>{key}</span>
                            <strong>{value}</strong>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </section>
              </>
            ) : null}
          </>
        ) : null}

        {activeTab === "roles" ? (
          <>
            <section className="panel">
              <div className="panel-header">
                <h2>Safety role query</h2>
                <span
                  className={`status-pill ${roleError ? "status-pill-error" : "status-pill-idle"}`}
                >
                  {roleLoading ? "Running" : roleStatus}
                </span>
              </div>

              <div className="form-grid">
                <label>
                  <span>User ID</span>
                  <input
                    value={roleUserId}
                    onChange={(event) => setRoleUserId(event.target.value)}
                    placeholder="e.g. S41447"
                  />
                </label>
              </div>

              <div className="actions">
                <button
                  className="primary-button"
                  type="button"
                  onClick={handleRoleFetch}
                  disabled={roleLoading}
                >
                  {roleLoading ? "Fetching…" : "Fetch roles"}
                </button>
                <p className="help-copy">
                  This checks the tenant’s custom safety-role objects for the user.
                </p>
              </div>

              {roleError ? <div className="error-box">{roleError}</div> : null}
            </section>

            {roleResult ? (
              <>
                <section className="panel">
                  <div className="panel-header">
                    <h2>Assigned roles</h2>
                    <span className="muted-copy">{roleResult.message}</span>
                  </div>

                  <div className="role-profile-block">
                    <RoleProfileLine profile={roleResult.userProfile} />
                  </div>

                  {roleResult.assignments.length ? (
                    <RoleAssignmentsTable
                      assignments={roleResult.assignments}
                    />
                  ) : (
                    <p className="help-copy">
                      No safety-role assignments were returned for this user.
                    </p>
                  )}
                </section>
              </>
            ) : null}
          </>
        ) : null}

        {activeTab === "api" ? (
          <>
            <section className="panel">
              <div className="panel-header">
                <h2>API testing and docs</h2>
                <span
                  className={`status-pill ${apiError ? "status-pill-error" : "status-pill-idle"}`}
                >
                  {apiLoading ? "Running" : apiStatus}
                </span>
              </div>

              {apiOptions ? (
                <>
                  <div className="doc-block">
                    <h3>Base URL</h3>
                    <code>{apiOptions.baseUrl}</code>
                  </div>

                  <div className="summary-columns">
                    <div>
                      <h3>Presets</h3>
                      <div className="preset-grid">
                        {apiOptions.presets.map((preset) => (
                          <button
                            key={preset.id}
                            className="preset-card"
                            type="button"
                            onClick={() => loadPreset(preset)}
                          >
                            <strong>{preset.title}</strong>
                            <span>{preset.description}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <h3>Notes</h3>
                      <ul className="summary-list">
                        {apiOptions.notes.map((note) => (
                          <li key={note}>
                            <span>{note}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </>
              ) : null}
            </section>

            <section className="panel">
              <div className="panel-header">
                <h2>Request builder</h2>
                <span className="muted-copy">GET requests only</span>
              </div>

              <div className="form-grid">
                <label className="full-span">
                  <span>Path</span>
                  <input
                    value={apiRequest.path}
                    onChange={(event) =>
                      setApiRequest((current) => ({
                        ...current,
                        path: event.target.value,
                      }))
                    }
                    placeholder="/odata/v2/EmployeeTime"
                  />
                </label>

                <label>
                  <span>Accept header</span>
                  <select
                    value={apiRequest.accept}
                    onChange={(event) =>
                      setApiRequest((current) => ({
                        ...current,
                        accept: event.target.value,
                      }))
                    }
                  >
                    <option value="application/json">application/json</option>
                    <option value="application/atom+xml">
                      application/atom+xml
                    </option>
                    <option value="text/plain">text/plain</option>
                  </select>
                </label>
              </div>

              <div className="param-editor">
                <div className="param-editor-header">
                  <h3>Query parameters</h3>
                  <button
                    className="ghost-button"
                    type="button"
                    onClick={addApiParamRow}
                  >
                    Add parameter
                  </button>
                </div>
                <div className="param-grid">
                  {apiRequest.queryParams.map((row) => (
                    <div className="param-row" key={row.id}>
                      <input
                        value={row.key}
                        onChange={(event) =>
                          updateApiParam(row.id, "key", event.target.value)
                        }
                        placeholder="$filter"
                      />
                      <input
                        value={row.value}
                        onChange={(event) =>
                          updateApiParam(row.id, "value", event.target.value)
                        }
                        placeholder="userId eq 'S41447'"
                      />
                      <button
                        className="ghost-button"
                        type="button"
                        onClick={() => removeApiParamRow(row.id)}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="actions">
                <button
                  className="primary-button"
                  type="button"
                  onClick={handleApiTest}
                  disabled={apiLoading}
                >
                  {apiLoading ? "Sending…" : "Send request"}
                </button>
              </div>

              {apiError ? <div className="error-box">{apiError}</div> : null}
            </section>

            {apiResponse ? (
              <section className="panel">
                <div className="panel-header">
                  <h2>Response</h2>
                  <span className="muted-copy">HTTP {apiResponse.status}</span>
                </div>

                <div className="doc-block">
                  <h3>Request URL</h3>
                  <code>{apiResponse.requestUrl}</code>
                </div>

                <div className="summary-columns">
                  <div>
                    <h3>Headers</h3>
                    <pre className="code-block">
                      {JSON.stringify(apiResponse.headers, null, 2)}
                    </pre>
                  </div>
                  <div>
                    <h3>Body</h3>
                    <pre className="code-block">
                      {stringifyBody(apiResponse.body)}
                    </pre>
                  </div>
                </div>
              </section>
            ) : null}
          </>
        ) : null}
      </main>
    </div>
  );
}
