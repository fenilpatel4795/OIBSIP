"use strict";

// React helpers and the task-storage key shared by the application.
const h = React.createElement;
const STORAGE_KEY = "daymark.tasks.v1";
const timestampFormatter = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit"
});

// Seed web-development examples only for a genuinely new browser-storage key.
function createStarterTasks() {
  const minutesBefore = (minutes) => new Date(Date.now() - minutes * 60 * 1000).toISOString();

  return [
    {
      id: "starter-mobile-navigation",
      text: "Build the mobile navigation for the landing page",
      completed: false,
      createdAt: minutesBefore(120),
      completedAt: null
    },
    {
      id: "starter-signup-validation",
      text: "Add form validation to the signup flow",
      completed: false,
      createdAt: minutesBefore(90),
      completedAt: null
    },
    {
      id: "starter-tablet-layout",
      text: "Review spacing and typography at tablet breakpoints",
      completed: false,
      createdAt: minutesBefore(55),
      completedAt: null
    },
    {
      id: "starter-accessibility-review",
      text: "Run a keyboard accessibility pass",
      completed: false,
      createdAt: minutesBefore(20),
      completedAt: null
    },
    {
      id: "starter-design-tokens",
      text: "Set up shared color and spacing tokens",
      completed: true,
      createdAt: minutesBefore(26 * 60),
      completedAt: minutesBefore(25 * 60)
    },
    {
      id: "starter-local-storage",
      text: "Connect task state to localStorage",
      completed: true,
      createdAt: minutesBefore(18 * 60),
      completedAt: minutesBefore(17 * 60)
    }
  ];
}

// Icons use inline SVG so the app does not depend on an additional icon library.
function Icon({ name }) {
  const paths = {
    add: "M12 5v14M5 12h14",
    check: "m5 12 4 4L19 6",
    edit: "m15 5 4 4M4 20l4.2-.9L19 8.3 15.7 5 4.9 15.8 4 20Z",
    delete: "M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3",
    warning: "M12 3 2.8 20h18.4L12 3Zm0 6v5m0 3v.1",
    pending: "M12 7v5l3 2m5-2a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z",
    completed: "m5 12 4 4L19 6",
    emptyPending: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
    emptyCompleted: "m5 12 4 4L19 6"
  };

  return h(
    "svg",
    {
      viewBox: "0 0 24 24",
      fill: "none",
      "aria-hidden": "true",
      focusable: "false"
    },
    h("path", {
      d: paths[name],
      stroke: "currentColor",
      strokeWidth: "1.8",
      strokeLinecap: "round",
      strokeLinejoin: "round"
    })
  );
}

// Check saved records before rendering so malformed storage is never overwritten.
function isValidTask(task) {
  return Boolean(
    task &&
    typeof task.id === "string" &&
    typeof task.text === "string" &&
    task.text.trim() &&
    typeof task.completed === "boolean" &&
    typeof task.createdAt === "string" &&
    Number.isFinite(Date.parse(task.createdAt)) &&
    (task.completedAt === null ||
      (typeof task.completedAt === "string" && Number.isFinite(Date.parse(task.completedAt))))
  );
}

// Load tasks once and surface storage or data errors instead of silently losing them.
function readStoredTasks() {
  try {
    const savedTasks = window.localStorage.getItem(STORAGE_KEY);
    if (savedTasks === null) {
      return { tasks: createStarterTasks(), available: true, message: "" };
    }

    const parsedTasks = JSON.parse(savedTasks);
    if (!Array.isArray(parsedTasks) || !parsedTasks.every(isValidTask)) {
      throw new Error("The saved task list has an unexpected format.");
    }

    return { tasks: parsedTasks, available: true, message: "" };
  } catch (error) {
    console.error("Unable to restore saved tasks:", error);
    return {
      tasks: [],
      available: false,
      message: "Saved tasks could not be read. This session will continue without changing the stored data."
    };
  }
}

// Format creation and completion times consistently for each task card.
function formatTimestamp(timestamp) {
  return timestampFormatter.format(new Date(timestamp));
}

// One editable task row used by both pending and completed lists.
function TaskCard({ task, onToggle, onEdit, onDelete }) {
  const [isEditing, setIsEditing] = React.useState(false);
  const [draft, setDraft] = React.useState(task.text);
  const [editError, setEditError] = React.useState("");
  const editInput = React.useRef(null);
  const inputId = `edit-${task.id}`;

  // Focus the editor as soon as inline editing begins.
  React.useEffect(() => {
    if (isEditing && editInput.current) {
      editInput.current.focus();
      editInput.current.select();
    }
  }, [isEditing]);

  function beginEditing() {
    setDraft(task.text);
    setEditError("");
    setIsEditing(true);
  }

  function cancelEditing() {
    setDraft(task.text);
    setEditError("");
    setIsEditing(false);
  }

  function saveEditing(event) {
    event.preventDefault();
    const updatedText = draft.trim();

    if (!updatedText) {
      setEditError("A task cannot be empty.");
      editInput.current.focus();
      return;
    }

    onEdit(task.id, updatedText);
    setIsEditing(false);
    setEditError("");
  }

  function handleEditKeyDown(event) {
    if (event.key === "Escape") {
      event.preventDefault();
      cancelEditing();
    }
  }

  if (isEditing) {
    return h(
      "li",
      { className: "task-card" },
      h(
        "form",
        { className: "task-edit-form", onSubmit: saveEditing },
        h("label", { className: "sr-only", htmlFor: inputId }, "Edit task"),
        h("textarea", {
          ref: editInput,
          id: inputId,
          className: "edit-input",
          value: draft,
          maxLength: 160,
          rows: 2,
          "aria-invalid": Boolean(editError),
          "aria-describedby": editError ? `${inputId}-error` : undefined,
          onChange: (event) => {
            setDraft(event.target.value);
            setEditError("");
          },
          onKeyDown: handleEditKeyDown
        }),
        editError
          ? h("p", { className: "edit-error", id: `${inputId}-error`, role: "alert" }, editError)
          : null,
        h(
          "div",
          { className: "edit-actions" },
          h("button", { className: "edit-button edit-button-save", type: "submit" }, "Save"),
          h("button", { className: "edit-button", type: "button", onClick: cancelEditing }, "Cancel")
        )
      )
    );
  }

  return h(
    "li",
    { className: `task-card${task.completed ? " task-card-completed" : ""}` },
    h(
      "div",
      { className: "task-card-main" },
      h(
        "button",
        {
          className: "complete-toggle",
          type: "button",
          "aria-label": task.completed ? `Move ${task.text} back to pending` : `Mark ${task.text} complete`,
          "aria-pressed": task.completed,
          onClick: () => onToggle(task.id)
        },
        task.completed ? h(Icon, { name: "check" }) : null
      ),
      h(
        "div",
        { className: "task-copy" },
        h("p", { className: "task-text" }, task.text),
        h(
          "p",
          { className: "task-timestamp" },
          h("time", { dateTime: task.createdAt }, `Added ${formatTimestamp(task.createdAt)}`),
          task.completed && task.completedAt
            ? h("time", { dateTime: task.completedAt }, `Completed ${formatTimestamp(task.completedAt)}`)
            : null
        )
      )
    ),
    h(
      "div",
      { className: "task-actions" },
      h(
        "button",
        {
          className: "task-action",
          type: "button",
          "aria-label": `Edit ${task.text}`,
          onClick: beginEditing
        },
        h(Icon, { name: "edit" }),
        h("span", null, "Edit")
      ),
      h(
        "button",
        {
          className: "task-action task-action-delete",
          type: "button",
          "aria-label": `Delete ${task.text}`,
          onClick: () => onDelete(task.id)
        },
        h(Icon, { name: "delete" }),
        h("span", null, "Delete")
      )
    )
  );
}

// Render one task category with its live count and a category-specific empty state.
function TaskList({ completed, tasks, onToggle, onEdit, onDelete }) {
  const title = completed ? "Completed tasks" : "Pending tasks";
  const headingId = completed ? "completed-heading" : "pending-heading";
  const countText = `${tasks.length} ${completed ? "completed" : "pending"}`;
  const iconName = completed ? "completed" : "pending";
  const emptyTitle = completed ? "Nothing shipped yet" : "Ready for your next build";
  const emptyMessage = completed
    ? "Completed features, fixes, and reviews will be collected here."
    : "Add a feature, fix, or idea above to start your development queue.";

  return h(
    "section",
    {
      className: `task-column${completed ? " task-column-completed" : ""}`,
      "aria-labelledby": headingId
    },
    h(
      "header",
      { className: "task-column-header" },
      h(
        "div",
        { className: "task-column-heading" },
        h("span", { className: "column-icon", "aria-hidden": "true" }, h(Icon, { name: iconName })),
        h("h2", { id: headingId }, title)
      ),
      h("span", { className: "task-count", "aria-live": "polite" }, countText)
    ),
    tasks.length === 0
      ? h(
          "div",
          { className: "empty-state" },
          h("span", { className: "empty-state-icon", "aria-hidden": "true" }, h(Icon, { name: completed ? "emptyCompleted" : "emptyPending" })),
          h("h3", null, emptyTitle),
          h("p", null, emptyMessage)
        )
      : h(
          "ul",
          { className: "task-list", "aria-label": title },
          tasks.map((task) =>
            h(TaskCard, {
              key: task.id,
              task,
              onToggle,
              onEdit,
              onDelete
            })
          )
        )
  );
}

// Main React component owns task data, persistence, and create/update/delete actions.
function App() {
  const [storageState, setStorageState] = React.useState(readStoredTasks);
  const [tasks, setTasks] = React.useState(() => storageState.tasks);
  const [newTask, setNewTask] = React.useState("");
  const [inputError, setInputError] = React.useState("");

  // Persist each task update, and report storage failures visibly to the user.
  React.useEffect(() => {
    if (!storageState.available) {
      return;
    }

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    } catch (error) {
      console.error("Unable to save tasks:", error);
      setStorageState({
        tasks,
        available: false,
        message: "Your tasks are available for this session, but browser storage prevented saving them."
      });
    }
  }, [tasks, storageState.available]);

  // Add a new pending task with creation metadata and clear the input on success.
  function addTask(event) {
    event.preventDefault();
    const text = newTask.trim();

    if (!text) {
      setInputError("Enter a task before adding it.");
      return;
    }

    if (text.length > 160) {
      setInputError("Keep each task to 160 characters or fewer.");
      return;
    }

    const now = new Date().toISOString();
    const id = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

    setTasks((currentTasks) => [
      {
        id,
        text,
        completed: false,
        createdAt: now,
        completedAt: null
      },
      ...currentTasks
    ]);
    setNewTask("");
    setInputError("");
  }

  // Toggle completion state and record or clear the completion timestamp.
  function toggleTask(taskId) {
    const completedAt = new Date().toISOString();
    setTasks((currentTasks) =>
      currentTasks.map((task) => {
        if (task.id !== taskId) {
          return task;
        }

        const completed = !task.completed;
        return { ...task, completed, completedAt: completed ? completedAt : null };
      })
    );
  }

  // Update a task's text while preserving its completion state and timestamps.
  function editTask(taskId, text) {
    setTasks((currentTasks) =>
      currentTasks.map((task) => (task.id === taskId ? { ...task, text } : task))
    );
  }

  // Permanently remove a task from the stored collection.
  function deleteTask(taskId) {
    setTasks((currentTasks) => currentTasks.filter((task) => task.id !== taskId));
  }

  const pendingTasks = tasks
    .filter((task) => !task.completed)
    .sort((first, second) => Date.parse(second.createdAt) - Date.parse(first.createdAt));
  const completedTasks = tasks
    .filter((task) => task.completed)
    .sort((first, second) => Date.parse(second.completedAt) - Date.parse(first.completedAt));

  return h(
    "main",
    { className: "app-shell" },
    h(
      "section",
      { className: "page-intro", "aria-labelledby": "page-title" },
      h(
        "div",
        null,
        h("p", { className: "eyebrow" }, "WEB DEVELOPMENT WORKSPACE"),
        h(
          "h1",
          { id: "page-title" },
          "Plan it. Build it.",
          h("span", null, " Ship it.")
        )
      ),
      h("p", { className: "intro-note" }, "A focused space for planning interfaces, closing bugs, and shipping better web experiences.")
    ),
    storageState.message
      ? h(
          "p",
          { className: "storage-notice", role: "status" },
          h(Icon, { name: "warning" }),
          h("span", null, storageState.message)
        )
      : null,
    h(
      "form",
      { className: "add-task-card", onSubmit: addTask, noValidate: true },
      h("label", { className: "add-task-label", htmlFor: "new-task" }, "What are you building next?"),
      h(
        "div",
        { className: "add-task-row" },
        h("input", {
          id: "new-task",
          className: "add-task-input",
          type: "text",
          value: newTask,
          maxLength: 160,
          placeholder: "e.g. Test the tablet navigation…",
          autoComplete: "off",
          "aria-invalid": Boolean(inputError),
          "aria-describedby": inputError ? "add-task-error" : undefined,
          onChange: (event) => {
            setNewTask(event.target.value);
            setInputError("");
          }
        }),
        h(
          "button",
          { className: "add-task-button", type: "submit" },
          h(Icon, { name: "add" }),
          h("span", null, "Add task")
        )
      ),
      h("p", { className: "form-error", id: "add-task-error", role: "alert", hidden: !inputError }, inputError)
    ),
    h(
      "div",
      { className: "task-columns" },
      h(TaskList, {
        completed: false,
        tasks: pendingTasks,
        onToggle: toggleTask,
        onEdit: editTask,
        onDelete: deleteTask
      }),
      h(TaskList, {
        completed: true,
        tasks: completedTasks,
        onToggle: toggleTask,
        onEdit: editTask,
        onDelete: deleteTask
      })
    )
  );
}

// Mount the React app after the document and React libraries have loaded.
const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(h(App));
