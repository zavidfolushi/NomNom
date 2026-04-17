type LogDetails = Record<string, unknown>;

type LogEntry = {
  level: "info" | "error";
  message: string;
  details: LogDetails | undefined;
  timestamp: string;
};

const serializeDetails = (details: LogDetails | undefined): LogDetails | undefined => {
  if (!details) {
    return undefined;
  }

  return Object.fromEntries(
    Object.entries(details).map(([key, value]) => [
      key,
      value instanceof Error
        ? {
            message: value.message,
            name: value.name,
            stack: value.stack,
          }
        : value,
    ]),
  );
};

const writeLog = (entry: LogEntry): void => {
  const payload = JSON.stringify({
    ...entry,
    details: serializeDetails(entry.details),
  });

  if (entry.level === "error") {
    console.error(payload);
    return;
  }

  console.info(payload);
};

export const logger = {
  info: (message: string, details?: LogDetails): void => {
    writeLog({
      level: "info",
      message,
      details,
      timestamp: new Date().toISOString(),
    });
  },
  error: (message: string, details?: LogDetails): void => {
    writeLog({
      level: "error",
      message,
      details,
      timestamp: new Date().toISOString(),
    });
  },
};
