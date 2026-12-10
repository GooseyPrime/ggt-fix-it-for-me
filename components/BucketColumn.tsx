import { listCopy } from "@/lib/result-copy";
import type { Bucket, Finding } from "@/lib/types";

export function BucketColumn({
  bucket,
  findings,
}: {
  bucket: Bucket;
  findings: Finding[];
}) {
  const copy = listCopy(bucket, findings.length);
  return (
    <div className="fifm-bucket ggt-result" style={{ marginTop: 0 }}>
      <h3>{copy.title}</h3>
      <p className="fifm-note" style={{ marginTop: 0 }}>
        {copy.text}
      </p>
      {findings.length === 0 ? null : (
        <ul>
          {findings.map((f) => (
            <li key={f.id}>
              <strong>{f.title}</strong>
              <div>{f.detail}</div>
              <p className="fifm-reason">{f.reason}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
