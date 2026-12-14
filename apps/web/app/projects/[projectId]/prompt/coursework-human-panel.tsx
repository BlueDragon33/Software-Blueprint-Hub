"use client";

import {useState,useTransition} from "react";
import type {CourseworkHumanDescriptor,CourseworkHumanOperation,CourseworkHumanResult} from "@blueprint-os/runtime/d1";
import {executeCourseworkHumanAction} from "./coursework-human-actions";

const labels:Record<CourseworkHumanOperation,string>={
  "route-allow":"Phê duyệt tuyến thử riêng",
  "case-allow":"Phê duyệt quyền đúng một ca",
  "route-revoke":"Thu hồi tuyến thử",
  "case-revoke":"Thu hồi quyền ca",
  dispatch:"Giao việc đã xác minh",
  review:"Đọc lại để nghiệm thu độc lập"
};
export function CourseworkHumanPanel({operations}:{operations:readonly CourseworkHumanDescriptor[]}){
  const [selected,setSelected]=useState<string|null>(null);
  const [result,setResult]=useState<CourseworkHumanResult|null>(null);
  const [pending,start]=useTransition();
  const operation=operations.find(o=>o.confirmationDigest===selected);
  return <section className="workspace-section" aria-label="Điều hành Coursework riêng">
    <h3>Điều hành Coursework riêng</h3>
    <p>Chọn từng quyết định và kiểm tra phạm vi đã ghim. Không cấp quyền Production hoặc tự mở Bắt đầu.</p>
    <label>Thao tác <select disabled={pending} value={selected??""} onChange={e=>{setSelected(e.target.value||null);setResult(null);}}>
      <option value="">Chọn thao tác</option>
      {operations.map(o=><option key={o.confirmationDigest} value={o.confirmationDigest}>{labels[o.operation]}</option>)}
    </select></label>
    {operation&&<>
      <pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{JSON.stringify(operation.scope,null,2)}</pre>
      <p><code>{operation.confirmationDigest}</code></p>
      <button type="button" className="secondary-button" disabled={pending} onClick={()=>start(async()=>{
        setResult(null);
        try{setResult(await executeCourseworkHumanAction(operation.operation,operation.confirmationDigest));}
        catch{setResult({ok:false,reason:"PROTECTED_M06_ROUTE_DENIED"});}
      })}>Xác nhận {labels[operation.operation].toLowerCase()}</button>
    </>}
    {result&&<div role="status">{result.ok?<><p>Đã nhận kết quả thao tác. Không phải phê chuẩn phát hành hay nghiệm thu cuối.</p><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{JSON.stringify(result,null,2)}</pre></>:<p>Chưa thực hiện được. Quyền, dữ liệu hoặc phiên bản hiện tại không khớp.</p>}</div>}
  </section>;
}
