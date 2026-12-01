import type { Options, ValidateFunction } from "ajv";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";

import referenceImportSchema from "../../../schemas/reference-import-manifest.v1.json";
import canonicalSchema from "../../../schemas/vertical-slice.contracts.v1.json";
import communicationSchema from "../../../schemas/communication-profile.v1.json";

export const verticalSliceContractNames = [
  "ProjectProfile",
  "ResolvedBlueprint",
  "WorkPackage",
  "QualityGate",
  "GateEvidence",
  "PromptProjection",
  "ArchitectureDecision",
  "Risk",
  "TechnicalDebt",
  "ReleaseRecord",
  "LessonLearned"
] as const;

export type VerticalSliceContractName = (typeof verticalSliceContractNames)[number];

export function contractSchemaRef(name: VerticalSliceContractName): string {
  return `${canonicalSchema.$id}#/$defs/${name}`;
}

export const communicationMessageNames = ["CapabilityRequest", "CapabilityResponse", "TaskInput", "TaskReceipt", "ResultInput", "ResultReceipt", "StatusRequest", "StatusResponse", "NextActionRequest", "NextActionResponse", "PortReport"] as const;
export type CommunicationMessageName = (typeof communicationMessageNames)[number];

export const referenceImportSchemaId = referenceImportSchema.$id;

export function createContractSchemaCompiler(code: NonNullable<Options["code"]> = {}) {
  const ajv = new Ajv2020({
    allErrors: true,
    strict: true,
    validateFormats: true,
    code
  });

  addFormats(ajv, { mode: "full" });
  ajv.addSchema(canonicalSchema);
  ajv.addSchema(referenceImportSchema);
  ajv.addSchema(communicationSchema);

  const validators = new Map<VerticalSliceContractName, ValidateFunction>();

  function getValidator(name: VerticalSliceContractName): ValidateFunction {
    const existing = validators.get(name);
    if (existing) {
      return existing;
    }

    const ref = contractSchemaRef(name);
    const compiled = ajv.getSchema(ref) ?? ajv.compile({ $ref: ref });
    validators.set(name, compiled);
    return compiled;
  }

  const referenceImportValidator =
    ajv.getSchema(referenceImportSchemaId) ?? ajv.compile(referenceImportSchema);

  function getCommunicationValidator(name: CommunicationMessageName): ValidateFunction {
    if (!communicationMessageNames.includes(name)) throw new TypeError("Unsupported communication schema");
    const ref = `${communicationSchema.$id}#/$defs/${name}`;
    return ajv.getSchema(ref) ?? ajv.compile({ $ref: ref });
  }
  return { ajv, getValidator, referenceImportValidator, getCommunicationValidator };
}
