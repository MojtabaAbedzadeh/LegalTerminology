import { LegalTerm } from '../types/legal';
import { TERMS_CIVIL } from './termsCivil';
import { TERMS_COMMERCIAL } from './termsCommercial';
import { TERMS_CRIMINAL } from './termsCriminal';
import { TERMS_PROCEDURE } from './termsProcedure';
import { TERMS_PUBLIC } from './termsPublic';
import { TERMS_STAGE1_PART_A } from './termsStage1PartA';
import { TERMS_STAGE1_PART_B } from './termsStage1PartB';
import { TERMS_STAGE1_PART_C } from './termsStage1PartC';
import { TERMS_STAGE1_PART_D } from './termsStage1PartD';
import { TERMS_STAGE1_PART_E } from './termsStage1PartE';
import { TERMS_STAGE2_CIVIL } from './termsStage2Civil';
import { TERMS_STAGE2_COMMERCIAL_PUBLIC } from './termsStage2CommercialPublic';
import { TERMS_STAGE2_PROCEDURE_CRIMINAL } from './termsStage2ProcedureCriminal';
import { TERMS_STAGE3_CIVIL_OBLIGATIONS } from './termsStage3CivilObligations';
import { TERMS_STAGE3_COMMERCIAL_PUBLIC } from './termsStage3CommercialPublic';
import { TERMS_STAGE3_PROCEDURE_CRIMINAL } from './termsStage3ProcedureCriminal';
import { TERMS_STAGE4_CIVIL_DOCTRINAL } from './termsStage4CivilDoctrinal';
import { TERMS_STAGE4_COMMERCIAL_PUBLIC } from './termsStage4CommercialPublic';
import { TERMS_STAGE4_PROCEDURE_CRIMINAL } from './termsStage4ProcedureCriminal';
import { TERMS_STAGE5_CIVIL_FAMILY_MEDICAL } from './termsStage5CivilFamilyMedical';
import { TERMS_STAGE5_COMMERCIAL_PUBLIC } from './termsStage5CommercialPublic';
import { TERMS_STAGE5_PROCEDURE_CRIMINAL } from './termsStage5ProcedureCriminal';
import { TERMS_STAGE6_CIVIL_CONTRACTS_FIQH } from './termsStage6CivilContractsFiqh';
import { TERMS_STAGE6_COMMERCIAL_PUBLIC } from './termsStage6CommercialPublic';
import { TERMS_STAGE6_PROCEDURE_CRIMINAL } from './termsStage6ProcedureCriminal';
import { TERMS_STAGE7_CIVIL_REGISTRATION_FIQH } from './termsStage7CivilRegistrationFiqh';
import { TERMS_STAGE7_COMMERCIAL_PUBLIC } from './termsStage7CommercialPublic';
import { TERMS_STAGE7_PROCEDURE_CRIMINAL } from './termsStage7ProcedureCriminal';
import { TERMS_STAGE8_CIVIL_CONTRACTS_FIQH } from './termsStage8CivilContractsFiqh';
import { TERMS_STAGE8_COMMERCIAL_PUBLIC } from './termsStage8CommercialPublic';
import { TERMS_STAGE8_PROCEDURE_CRIMINAL } from './termsStage8ProcedureCriminal';
import { TERMS_STAGE9_CIVIL_OBLIGATIONS_FIQH } from './termsStage9CivilObligationsFiqh';
import { TERMS_STAGE9_COMMERCIAL_PUBLIC } from './termsStage9CommercialPublic';
import { TERMS_STAGE9_PROCEDURE_CRIMINAL } from './termsStage9ProcedureCriminal';
import { TERMS_STAGE10_CIVIL_PROPERTY_FIQH } from './termsStage10CivilPropertyFiqh';
import { TERMS_STAGE10_COMMERCIAL_PUBLIC } from './termsStage10CommercialPublic';
import { TERMS_STAGE10_PROCEDURE_CRIMINAL } from './termsStage10ProcedureCriminal';
import { TERMS_STAGE11_CIVIL_CONTRACTS_FIQH } from './termsStage11CivilContractsFiqh';
import { TERMS_STAGE11_COMMERCIAL_PUBLIC } from './termsStage11CommercialPublic';
import { TERMS_STAGE11_PROCEDURE_CRIMINAL } from './termsStage11ProcedureCriminal';
import { TERMS_STAGE12_CIVIL_CONTRACTS_FIQH } from './termsStage12CivilContractsFiqh';
import { TERMS_STAGE12_COMMERCIAL_PUBLIC } from './termsStage12CommercialPublic';
import { TERMS_STAGE12_PROCEDURE_CRIMINAL } from './termsStage12ProcedureCriminal';
import { TERMS_STAGE13_CIVIL_CONTRACTS_FIQH } from './termsStage13CivilContractsFiqh';
import { TERMS_STAGE13_COMMERCIAL_PUBLIC } from './termsStage13CommercialPublic';
import { TERMS_STAGE13_PROCEDURE_CRIMINAL } from './termsStage13ProcedureCriminal';
import { TERMS_STAGE14_CIVIL_CONTRACTS_FIQH } from './termsStage14CivilContractsFiqh';
import { TERMS_STAGE14_COMMERCIAL_PUBLIC } from './termsStage14CommercialPublic';
import { TERMS_STAGE14_PROCEDURE_CRIMINAL } from './termsStage14ProcedureCriminal';
import { TERMS_STAGE15_CIVIL_CONTRACTS_FIQH } from './termsStage15CivilContractsFiqh';
import { TERMS_STAGE15_COMMERCIAL_PUBLIC } from './termsStage15CommercialPublic';
import { TERMS_STAGE15_PROCEDURE_CRIMINAL } from './termsStage15ProcedureCriminal';
import { TERMS_STAGE16_CIVIL_CONTRACTS_FIQH } from './termsStage16CivilContractsFiqh';
import { TERMS_STAGE16_COMMERCIAL_PUBLIC } from './termsStage16CommercialPublic';
import { TERMS_STAGE16_PROCEDURE_CRIMINAL } from './termsStage16ProcedureCriminal';
import { TERMS_STAGE17_CIVIL_CONTRACTS_FIQH } from './termsStage17CivilContractsFiqh';
import { TERMS_STAGE17_COMMERCIAL_PUBLIC } from './termsStage17CommercialPublic';
import { TERMS_STAGE17_PROCEDURE_CRIMINAL } from './termsStage17ProcedureCriminal';
import { TERMS_STAGE18_CIVIL_CONTRACTS_FIQH } from './termsStage18CivilContractsFiqh';
import { TERMS_STAGE18_COMMERCIAL_PUBLIC } from './termsStage18CommercialPublic';
import { TERMS_STAGE18_PROCEDURE_CRIMINAL } from './termsStage18ProcedureCriminal';
import { TERMS_STAGE19_CIVIL_CONTRACTS_FIQH } from './termsStage19CivilContractsFiqh';
import { TERMS_STAGE19_COMMERCIAL_PUBLIC } from './termsStage19CommercialPublic';
import { TERMS_STAGE19_PROCEDURE_CRIMINAL } from './termsStage19ProcedureCriminal';
import { TERMS_STAGE20_PART_A } from './termsStage20PartA';
import { TERMS_STAGE20_PART_B } from './termsStage20PartB';
import { TERMS_STAGE21_PART_A } from './termsStage21PartA';
import { TERMS_STAGE21_PART_B } from './termsStage21PartB';
import { TERMS_STAGE22_PART_A } from './termsStage22PartA';
import { TERMS_STAGE22_PART_B } from './termsStage22PartB';
import { TERMS_STAGE23_PART_A } from './termsStage23PartA';
import { TERMS_STAGE23_PART_B } from './termsStage23PartB';
import { TERMS_STAGE24_PART_A } from './termsStage24PartA';
import { TERMS_STAGE24_PART_B } from './termsStage24PartB';
import { TERMS_STAGE26_PART_B } from './termsStage26PartB';
import { TERMS_STAGE27_PART_A } from './termsStage27PartA';
import { TERMS_STAGE29_PART_A } from './termsStage29PartA';
import { TERMS_STAGE29_PART_B } from './termsStage29PartB';
import { TERMS_STAGE30_PART_A } from './termsStage30PartA';
import { TERMS_STAGE30_PART_B } from './termsStage30PartB';
import { TERMS_STAGE31_PART_A } from './termsStage31PartA';
import { TERMS_STAGE31_PART_B } from './termsStage31PartB';
import { TERMS_STAGE32_PART_A } from './termsStage32PartA';
import { TERMS_STAGE32_PART_B } from './termsStage32PartB';
import { TERMS_STAGE33_PART_A } from './termsStage33PartA';
import { TERMS_STAGE33_PART_B } from './termsStage33PartB';
import { TERMS_STAGE34_PART_A } from './termsStage34PartA';
import { TERMS_STAGE34_PART_B } from './termsStage34PartB';
import { TERMS_STAGE35_PART_A } from './termsStage35PartA';
import { TERMS_STAGE35_PART_B } from './termsStage35PartB';
import { TERMS_STAGE36_PART_A } from './termsStage36PartA';
import { TERMS_STAGE36_PART_B } from './termsStage36PartB';
import { TERMS_STAGE37_PART_A } from './termsStage37PartA';
import { TERMS_STAGE37_PART_B } from './termsStage37PartB';
import { TERMS_STAGE38_PART_A } from './termsStage38PartA';
import { TERMS_STAGE38_PART_B } from './termsStage38PartB';
import { TERMS_STAGE39_PART_A } from './termsStage39PartA';
import { TERMS_STAGE39_PART_B } from './termsStage39PartB';
import { TERMS_SUPPLEMENTAL } from './termsSupplemental';

const RAW_TERMS: LegalTerm[] = [
  ...TERMS_CIVIL,
  ...TERMS_CRIMINAL,
  ...TERMS_COMMERCIAL,
  ...TERMS_PROCEDURE,
  ...TERMS_PUBLIC,
  ...TERMS_SUPPLEMENTAL,
  ...TERMS_STAGE1_PART_A,
  ...TERMS_STAGE1_PART_B,
  ...TERMS_STAGE1_PART_C,
  ...TERMS_STAGE1_PART_D,
  ...TERMS_STAGE1_PART_E,
  ...TERMS_STAGE2_CIVIL,
  ...TERMS_STAGE2_PROCEDURE_CRIMINAL,
  ...TERMS_STAGE2_COMMERCIAL_PUBLIC,
  ...TERMS_STAGE3_CIVIL_OBLIGATIONS,
  ...TERMS_STAGE3_PROCEDURE_CRIMINAL,
  ...TERMS_STAGE3_COMMERCIAL_PUBLIC,
  ...TERMS_STAGE4_CIVIL_DOCTRINAL,
  ...TERMS_STAGE4_PROCEDURE_CRIMINAL,
  ...TERMS_STAGE4_COMMERCIAL_PUBLIC,
  ...TERMS_STAGE5_CIVIL_FAMILY_MEDICAL,
  ...TERMS_STAGE5_PROCEDURE_CRIMINAL,
  ...TERMS_STAGE5_COMMERCIAL_PUBLIC,
  ...TERMS_STAGE6_CIVIL_CONTRACTS_FIQH,
  ...TERMS_STAGE6_PROCEDURE_CRIMINAL,
  ...TERMS_STAGE6_COMMERCIAL_PUBLIC,
  ...TERMS_STAGE7_CIVIL_REGISTRATION_FIQH,
  ...TERMS_STAGE7_PROCEDURE_CRIMINAL,
  ...TERMS_STAGE7_COMMERCIAL_PUBLIC,
  ...TERMS_STAGE8_CIVIL_CONTRACTS_FIQH,
  ...TERMS_STAGE8_PROCEDURE_CRIMINAL,
  ...TERMS_STAGE8_COMMERCIAL_PUBLIC,
  ...TERMS_STAGE9_CIVIL_OBLIGATIONS_FIQH,
  ...TERMS_STAGE9_PROCEDURE_CRIMINAL,
  ...TERMS_STAGE9_COMMERCIAL_PUBLIC,
  ...TERMS_STAGE10_CIVIL_PROPERTY_FIQH,
  ...TERMS_STAGE10_PROCEDURE_CRIMINAL,
  ...TERMS_STAGE10_COMMERCIAL_PUBLIC,
  ...TERMS_STAGE11_CIVIL_CONTRACTS_FIQH,
  ...TERMS_STAGE11_PROCEDURE_CRIMINAL,
  ...TERMS_STAGE11_COMMERCIAL_PUBLIC,
  ...TERMS_STAGE12_CIVIL_CONTRACTS_FIQH,
  ...TERMS_STAGE12_PROCEDURE_CRIMINAL,
  ...TERMS_STAGE12_COMMERCIAL_PUBLIC,
  ...TERMS_STAGE13_CIVIL_CONTRACTS_FIQH,
  ...TERMS_STAGE13_PROCEDURE_CRIMINAL,
  ...TERMS_STAGE13_COMMERCIAL_PUBLIC,
  ...TERMS_STAGE14_CIVIL_CONTRACTS_FIQH,
  ...TERMS_STAGE14_PROCEDURE_CRIMINAL,
  ...TERMS_STAGE14_COMMERCIAL_PUBLIC,
  ...TERMS_STAGE15_CIVIL_CONTRACTS_FIQH,
  ...TERMS_STAGE15_PROCEDURE_CRIMINAL,
  ...TERMS_STAGE15_COMMERCIAL_PUBLIC,
  ...TERMS_STAGE16_CIVIL_CONTRACTS_FIQH,
  ...TERMS_STAGE16_PROCEDURE_CRIMINAL,
  ...TERMS_STAGE16_COMMERCIAL_PUBLIC,
  ...TERMS_STAGE17_CIVIL_CONTRACTS_FIQH,
  ...TERMS_STAGE17_PROCEDURE_CRIMINAL,
  ...TERMS_STAGE17_COMMERCIAL_PUBLIC,
  ...TERMS_STAGE18_CIVIL_CONTRACTS_FIQH,
  ...TERMS_STAGE18_PROCEDURE_CRIMINAL,
  ...TERMS_STAGE18_COMMERCIAL_PUBLIC,
  ...TERMS_STAGE19_CIVIL_CONTRACTS_FIQH,
  ...TERMS_STAGE19_PROCEDURE_CRIMINAL,
  ...TERMS_STAGE19_COMMERCIAL_PUBLIC,
  ...TERMS_STAGE20_PART_A,
  ...TERMS_STAGE20_PART_B,
  ...TERMS_STAGE21_PART_A,
  ...TERMS_STAGE21_PART_B,
  ...TERMS_STAGE22_PART_A,
  ...TERMS_STAGE22_PART_B,
  ...TERMS_STAGE23_PART_A,
  ...TERMS_STAGE23_PART_B,
  ...TERMS_STAGE24_PART_A,
  ...TERMS_STAGE24_PART_B,
  ...TERMS_STAGE26_PART_B,
  ...TERMS_STAGE27_PART_A,
  ...TERMS_STAGE29_PART_A,
  ...TERMS_STAGE29_PART_B,
  ...TERMS_STAGE30_PART_A,
  ...TERMS_STAGE30_PART_B,
  ...TERMS_STAGE31_PART_A,
  ...TERMS_STAGE31_PART_B,
  ...TERMS_STAGE32_PART_A,
  ...TERMS_STAGE32_PART_B,
  ...TERMS_STAGE33_PART_A,
  ...TERMS_STAGE33_PART_B,
  ...TERMS_STAGE34_PART_A,
  ...TERMS_STAGE34_PART_B,
  ...TERMS_STAGE35_PART_A,
  ...TERMS_STAGE35_PART_B,
  ...TERMS_STAGE36_PART_A,
  ...TERMS_STAGE36_PART_B,
  ...TERMS_STAGE37_PART_A,
  ...TERMS_STAGE37_PART_B,
  ...TERMS_STAGE38_PART_A,
  ...TERMS_STAGE38_PART_B,
  ...TERMS_STAGE39_PART_A,
  ...TERMS_STAGE39_PART_B,
];

const seen = new Set<string>();
export const LEGAL_TERMS: LegalTerm[] = RAW_TERMS.filter((term) => {
  if (seen.has(term.id)) return false;
  seen.add(term.id);
  return true;
});
