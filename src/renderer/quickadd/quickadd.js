// The quick add box: a name and a time from the same quick choices as the main window's picker.
const $ = (id) => document.getElementById(id);

const choices = window.datetime.quickTimes(Date.now());
$('when').replaceChildren(...choices.map((choice, i) => {
  const option = document.createElement('option');
  option.value = String(i);
  option.textContent = choice.label;
  return option;
}));

$('form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const choice = choices[Number($('when').value)];
  const result = await window.quickApi.addTask({ title: $('title').value, due: choice ? choice.ms : NaN, repeat: 'none' });
  if (result.error) {
    $('error').textContent = result.error;
    return;
  }
  window.quickApi.close();
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') window.quickApi.close();
});
$('title').focus();
