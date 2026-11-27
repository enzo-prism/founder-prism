import { agentNames } from "./agentClients";

export function AgentLinks() {
  return (
    <ul className="agent-marks" aria-label="Agent setup guides">
      {Object.entries(agentNames).map(([id, name]) => (
        <li key={id}>
          <a href={"/agents/" + id} aria-label={name + " setup guide"}>
            <img
              src={"/agent-marks/" + id + ".webp"}
              alt=""
              width="23"
              height="23"
            />
            {name}
          </a>
        </li>
      ))}
    </ul>
  );
}
