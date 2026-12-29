defmodule Moodspace.Domain.Permissions do
  @moduledoc "Matrice de droits pure : le bail ne remplace jamais le rôle."
  def allowed?(:owner, _action, _can_export), do: true
  def allowed?(:editor, action, _), do: action in [:read, :edit, :upload, :export]
  def allowed?(:viewer, :read, _), do: true
  def allowed?(:viewer, :export, true), do: true
  def allowed?(_, _, _), do: false
end
