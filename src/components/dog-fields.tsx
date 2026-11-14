import { Field, NativeSelect } from "@/components/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toDateInput } from "@/lib/format";

type DogDefaults = {
  id?: string;
  name?: string;
  breed?: string;
  ageLabel?: string;
  sex?: string;
  weightLbs?: number | null;
  altered?: string;
  microchip?: string | null;
  intakeDate?: Date;
  status?: string;
  fosterName?: string | null;
  fosterPhone?: string | null;
  publicBio?: string;
  staffNotes?: string;
  adopterEmail?: string | null;
};

export function DogFields({ dog }: { dog?: DogDefaults }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="id" defaultValue={dog?.id ?? ""} />
      <Field label="Name">
        <Input name="name" required defaultValue={dog?.name ?? ""} placeholder="Mango" />
      </Field>
      <Field label="Breed or mix">
        <Input name="breed" required defaultValue={dog?.breed ?? ""} placeholder="Hound mix" />
      </Field>
      <Field label="Age" hint="Write what you know, such as “about 3 years” or “8 months”.">
        <Input name="ageLabel" required defaultValue={dog?.ageLabel ?? ""} />
      </Field>
      <Field label="Sex">
        <NativeSelect name="sex" defaultValue={dog?.sex ?? "UNKNOWN"}>
          <option value="FEMALE">Female</option>
          <option value="MALE">Male</option>
          <option value="UNKNOWN">Unknown</option>
        </NativeSelect>
      </Field>
      <Field label="Weight (pounds)">
        <Input name="weightLbs" inputMode="decimal" defaultValue={dog?.weightLbs ?? ""} placeholder="46" />
      </Field>
      <Field label="Spay / neuter">
        <NativeSelect name="altered" defaultValue={dog?.altered ?? "UNKNOWN"}>
          <option value="YES">Spayed or neutered</option>
          <option value="NO">Not yet</option>
          <option value="UNKNOWN">Not recorded</option>
        </NativeSelect>
      </Field>
      <Field label="Microchip">
        <Input name="microchip" defaultValue={dog?.microchip ?? ""} />
      </Field>
      <Field label="Intake date">
        <Input name="intakeDate" type="date" required defaultValue={dog?.intakeDate ? toDateInput(dog.intakeDate) : ""} />
      </Field>
      <Field label="Status">
        <NativeSelect name="status" defaultValue={dog?.status ?? "AVAILABLE"}>
          <option value="AVAILABLE">Available</option>
          <option value="FOSTERED">In foster</option>
          <option value="ADOPTED">Adopted</option>
        </NativeSelect>
      </Field>
      <Field label="Adopter email" hint="Used to connect their login. Required once the dog is adopted.">
        <Input name="adopterEmail" type="email" defaultValue={dog?.adopterEmail ?? ""} placeholder="name@example.com" />
      </Field>
      <Field label="Foster name" hint="Leave blank if the dog is not in a foster home.">
        <Input name="fosterName" defaultValue={dog?.fosterName ?? ""} />
      </Field>
      <Field label="Foster phone">
        <Input name="fosterPhone" defaultValue={dog?.fosterPhone ?? ""} />
      </Field>
      <Field label="Story for the public page" className="sm:col-span-2">
        <Textarea name="publicBio" defaultValue={dog?.publicBio ?? ""} placeholder="Who this dog is, in a few plain sentences." />
      </Field>
      <Field label="Staff notes" hint="Medical details and foster notes stay off the public page." className="sm:col-span-2">
        <Textarea name="staffNotes" defaultValue={dog?.staffNotes ?? ""} />
      </Field>
    </div>
  );
}
